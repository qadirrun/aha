import { NextRequest, NextResponse } from 'next/server';
import { readFile, writeFile, rename, mkdir } from 'node:fs/promises';
import { createHash, randomUUID } from 'node:crypto';
import path from 'node:path';
export const runtime='nodejs';
export const dynamic='force-dynamic';
const root=path.join(process.cwd(),'data');
type Row={id:string;File_Name:string;[field:string]:unknown};
const key=(file:string)=>createHash('sha256').update(file).digest('hex');
const docPath=(file:string)=>path.join(root,'documents',key(file)+'.jsonl');
async function catalog():Promise<string[]>{
  try{return JSON.parse(await readFile(path.join(root,'documents','index.json'),'utf8'));}
  catch(e){if((e as NodeJS.ErrnoException).code!=='ENOENT')throw e; const sample:Row[]=JSON.parse(await readFile(path.join(root,'parameters.json'),'utf8'));return [...new Set(sample.map(r=>r.File_Name))].sort();}
}
async function rowsFor(file:string):Promise<Row[]>{
  try{return (await readFile(docPath(file),'utf8')).split('\n').filter(Boolean).map(s=>JSON.parse(s));}
  catch(e){if((e as NodeJS.ErrnoException).code!=='ENOENT')throw e;const sample:Row[]=JSON.parse(await readFile(path.join(root,'parameters.json'),'utf8'));return sample.filter(r=>r.File_Name===file);}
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
  await mkdir(path.join(root,'documents'),{recursive:true});const target=docPath(file);const tmp=target+'.'+randomUUID()+'.tmp';await writeFile(tmp,merged.map(r=>JSON.stringify(r)).join('\n')+(merged.length?'\n':''),'utf8');await rename(tmp,target);return NextResponse.json({ok:true});
}catch(e){return NextResponse.json({error:String(e)},{status:500});}}
