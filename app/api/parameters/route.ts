import { NextRequest, NextResponse } from 'next/server';
import { read, save, docKey, missing, updateSummary, cloudStorage } from '../../../lib/storage';
import {
  reviewStatus,
  type ReviewRow
} from '../../../lib/review-status';import { validateRecords, type CheckRow } from '../../../lib/review-check';
export const runtime='nodejs';
export const dynamic='force-dynamic';
type Row = ReviewRow & {
  id: string;
  File_Name: string;
  [field: string]: unknown;
};
async function catalog():Promise<string[]>{
  try{return JSON.parse((await read('data/documents/index.json')).text);}
  catch(e){if(!missing(e)||cloudStorage())throw e; const sample:Row[]=JSON.parse((await read('data/parameters.json')).text);return [...new Set(sample.map(r=>r.File_Name))].sort();}
}
async function rowsFor(file:string):Promise<Row[]>{
  try{return ((await read(docKey(file))).text).split('\n').filter(Boolean).map(s=>JSON.parse(s));}
  catch(e){if(!missing(e)||cloudStorage())throw e;const sample:Row[]=JSON.parse((await read('data/parameters.json')).text);return sample.filter(r=>r.File_Name===file);}
}
export async function GET(req:NextRequest){try{const files=await catalog();const file=req.nextUrl.searchParams.get('file')||files[0];if(file&&!files.includes(file))return NextResponse.json({error:'Unknown document'},{status:404});const rows=file?await rowsFor(file):[];return NextResponse.json({files,rows,status:reviewStatus(rows)});}catch(e){return NextResponse.json({error:String(e)},{status:500});}}
export async function PATCH(req:NextRequest){try{
  const {file,rows,action="save",acknowledgeWarnings}=await req.json() as {file:string;rows:Row[];action?:"save"|"check"|"validate";acknowledgeWarnings?:boolean};
  if(!["save","check","validate"].includes(action))return NextResponse.json({error:"Invalid action"},{status:400});
  if(!file||!(await catalog()).includes(file)||!Array.isArray(rows)||rows.length>100000||rows.some(r=>r.File_Name!==file))return NextResponse.json({error:'Invalid payload'},{status:400});
  const original=await rowsFor(file);const changes=new Map(rows.map(r=>[r.id,r]));
  if(changes.size!==rows.length||rows.some(r=>typeof r.id!=="string"||!r.id)||original.some(r=>!changes.has(r.id)))return NextResponse.json({error:'Unexpected row IDs'},{status:400});
  const byId=new Map(original.map(r=>[r.id,r]));
  const editable=['Parameter','Value','Unit','Section','Condition','Verification_Status'];
  if(rows.some(r=>!byId.has(r.id)&&(r.Is_Manual!==true||!Number.isInteger(r.Page_No)||Number(r.Page_No)<1)))return NextResponse.json({error:'Invalid manual row'},{status:400});
  if(rows.some(r=>r.Table_ID!==undefined && (typeof r.Table_ID!=="string" || !Array.isArray(r.Table_Headers) || r.Table_Headers.length<2 || r.Table_Headers.length>30 || r.Table_Headers.some(h=>typeof h!=="string"||!h.trim()) || new Set(r.Table_Headers.map(h=>h.trim().toLowerCase())).size!==r.Table_Headers.length || !Array.isArray(r.Table_Values) || r.Table_Values.length!==r.Table_Headers.length || r.Table_Values.some(v=>typeof v!=="string") || typeof r.Table_Shared!=="boolean" || (r.Table_Shared && r.Table_Values.slice(1).some(v=>v.trim())))))return NextResponse.json({error:'Invalid table structure'},{status:400});
  const merged=rows.map(change=>{const prior=byId.get(change.id);const next:Row=prior?{...prior}:{id:change.id,File_Name:file,Page_No:change.Page_No,Tag_No:typeof change.Tag_No==='string'?change.Tag_No:'',Raw_Value:'',Parameter_BBox:null,Value_BBox:null,Source_Row:0,Review_Flag:'Manual entry',Is_Manual:true};for(const field of editable)if(typeof change[field]==='string')next[field]=change[field];next.Is_Deleted=change.Is_Deleted===true;if(change.Table_ID){if(prior&&!prior.Table_ID&&!prior.Pre_Table_Extraction)next.Pre_Table_Extraction={Parameter:prior.Parameter,Value:prior.Value,Unit:prior.Unit,Condition:prior.Condition,Section:prior.Section};for(const field of ['Table_ID','Table_Title','Table_Headers','Table_Values','Table_Shared'])next[field]=change[field];}else if(prior?.Table_ID){for(const field of ['Table_ID','Table_Title','Table_Headers','Table_Values','Table_Shared'])delete next[field];next.Value_BBox=null;}return next;});
  if(action!=="save"){
    if(!merged.some(r=>!r.Is_Deleted))return NextResponse.json({error:"No active parameters"},{status:400});
    const issues=validateRecords(merged as unknown as CheckRow[]);
    if(issues.some(i=>i.level==="error")|| (issues.length&&!acknowledgeWarnings))return NextResponse.json({error:"Resolve errors and acknowledge warnings",issues},{status:400});
  }
  if(action==="validate"){
    // Approval applies only to the previously checked, unchanged data.
    const content=(r:Row)=>JSON.stringify([r.id,r.File_Name,r.Page_No,r.Tag_No,r.Parameter,r.Value,r.Unit,r.Section,r.Condition,!!r.Is_Deleted,r.Table_ID,r.Table_Title,r.Table_Headers,r.Table_Values,r.Table_Shared]);
    if(reviewStatus(original)!=="Ready to validate"||original.length!==merged.length||original.some((r,i)=>content(r)!==content(merged[i])))return NextResponse.json({error:"Document changed or was not checked. Run Check again."},{status:409});
  }
  const status=action==="validate"?"All verified":action==="check"?"Ready to validate":"In progress";
  for(const r of merged){r.Document_Review_Status=status;r.Verification_Status=action==="validate"&&!r.Is_Deleted?"Verified":"Pending";}
  if(cloudStorage()) await read('data/documents/summaries.json');
  await save(docKey(file),merged.map(r=>JSON.stringify(r)).join('\n')+(merged.length?'\n':''));
  await updateSummary(file,merged);
  return NextResponse.json({ok:true,rows:merged,status});
}catch(e){return NextResponse.json({error:String(e)},{status:500});}}
