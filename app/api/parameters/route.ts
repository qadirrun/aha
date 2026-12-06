import { NextRequest, NextResponse } from 'next/server';
import { read, save, docKey, missing, updateSummary, cloudStorage } from '../../../lib/storage';
export const runtime='nodejs';
export const dynamic='force-dynamic';
type Row={id:string;File_Name:string;[field:string]:unknown};
async function catalog():Promise<string[]>{
  try{return JSON.parse((await read('data/documents/index.json')).text);}
  catch(e){if(!missing(e)||cloudStorage())throw e; const sample:Row[]=JSON.parse((await read('data/parameters.json')).text);return [...new Set(sample.map(r=>r.File_Name))].sort();}
}
async function rowsFor(file:string):Promise<Row[]>{
  try{return ((await read(docKey(file))).text).split('\n').filter(Boolean).map(s=>JSON.parse(s));}
  catch(e){if(!missing(e)||cloudStorage())throw e;const sample:Row[]=JSON.parse((await read('data/parameters.json')).text);return sample.filter(r=>r.File_Name===file);}
}
export async function GET(req:NextRequest){try{const files=await catalog();const file=req.nextUrl.searchParams.get('file')||files[0];if(file&&!files.includes(file))return NextResponse.json({error:'Unknown document'},{status:404});return NextResponse.json({files,rows:file?await rowsFor(file):[]});}catch(e){return NextResponse.json({error:String(e)},{status:500});}}
export async function PATCH(req:NextRequest){try{
  const {file,rows}=await req.json() as {file:string;rows:Row[]};
  if(!file||!(await catalog()).includes(file)||!Array.isArray(rows)||rows.length>100000||rows.some(r=>r.File_Name!==file))return NextResponse.json({error:'Invalid payload'},{status:400});
  const original=await rowsFor(file);const changes=new Map(rows.map(r=>[r.id,r]));
  if(changes.size!==rows.length||rows.some(r=>typeof r.id!=="string"||!r.id)||original.some(r=>!changes.has(r.id)))return NextResponse.json({error:'Unexpected row IDs'},{status:400});
  const byId=new Map(original.map(r=>[r.id,r]));
  const editable=['Parameter','Value','Unit','Section','Condition','Verification_Status'];
  if(rows.some(r=>!byId.has(r.id)&&(r.Is_Manual!==true||!Number.isInteger(r.Page_No)||Number(r.Page_No)<1)))return NextResponse.json({error:'Invalid manual row'},{status:400});
  if(rows.some(r=>r.Table_ID!==undefined && (typeof r.Table_ID!=="string" || !Array.isArray(r.Table_Headers) || r.Table_Headers.length<2 || r.Table_Headers.length>30 || r.Table_Headers.some(h=>typeof h!=="string"||!h.trim()) || new Set(r.Table_Headers.map(h=>h.trim().toLowerCase())).size!==r.Table_Headers.length || !Array.isArray(r.Table_Values) || r.Table_Values.length!==r.Table_Headers.length || r.Table_Values.some(v=>typeof v!=="string") || typeof r.Table_Shared!=="boolean" || (r.Table_Shared && r.Table_Values.slice(1).some(v=>v.trim())))))return NextResponse.json({error:'Invalid table structure'},{status:400});
  const merged=rows.map(change=>{const prior=byId.get(change.id);const next:Row=prior?{...prior}:{id:change.id,File_Name:file,Page_No:change.Page_No,Tag_No:typeof change.Tag_No==='string'?change.Tag_No:'',Raw_Value:'',Parameter_BBox:null,Value_BBox:null,Source_Row:0,Review_Flag:'Manual entry',Is_Manual:true};for(const field of editable)if(typeof change[field]==='string')next[field]=change[field];next.Is_Deleted=change.Is_Deleted===true;if(change.Table_ID){if(prior&&!prior.Table_ID&&!prior.Pre_Table_Extraction)next.Pre_Table_Extraction={Parameter:prior.Parameter,Value:prior.Value,Unit:prior.Unit,Condition:prior.Condition,Section:prior.Section};for(const field of ['Table_ID','Table_Title','Table_Headers','Table_Values','Table_Shared'])next[field]=change[field];}else if(prior?.Table_ID){for(const field of ['Table_ID','Table_Title','Table_Headers','Table_Values','Table_Shared'])delete next[field];next.Value_BBox=null;}return next;});
  if(cloudStorage()) await read('data/documents/summaries.json');
  await save(docKey(file),merged.map(r=>JSON.stringify(r)).join('\n')+(merged.length?'\n':''));
  await updateSummary(file,merged);
  return NextResponse.json({ok:true});
}catch(e){return NextResponse.json({error:String(e)},{status:500});}}
