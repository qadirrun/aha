import { NextRequest, NextResponse } from 'next/server';
import { read, docKey, cloudStorage, missing, type Summary } from '../../../lib/storage';
export const runtime='nodejs';
export const dynamic='force-dynamic';
type Row={File_Name:string; Page_No?:number; Is_Deleted?:boolean; Is_Manual?:boolean; Verification_Status?:string};
type Status='Not started'|'In progress'|'All verified'|'Unavailable';
function dataset(file:string){const n=file.toUpperCase();return /(?:^|[_-])BNCPP(?:[_-]|\.|$)/.test(n)?'BNCPP':/(?:^|[_-])BOCPP(?:[_-]|\.|$)/.test(n)?'BOCPP':'UNCLASSIFIED';}
export async function GET(req:NextRequest){try{
 const p=req.nextUrl.searchParams;
 let sample:Row[]|undefined; let files:string[];
 try{files=JSON.parse((await read('data/documents/index.json')).text);}catch(e){if(!missing(e)||cloudStorage())throw e;sample=JSON.parse((await read('data/parameters.json')).text) as Row[];files=[...new Set(sample.map(r=>r.File_Name))];}
 files=[...new Set(files)].sort((a,b)=>a.localeCompare(b));
 const group=p.get('group')==='BOCPP'?'BOCPP':'BNCPP';
 const counts={BNCPP:files.filter(f=>dataset(f)==='BNCPP').length,BOCPP:files.filter(f=>dataset(f)==='BOCPP').length,UNCLASSIFIED:files.filter(f=>dataset(f)==='UNCLASSIFIED').length};
 const groupFiles=files.filter(f=>dataset(f)===group);
 const summaries:Summary[]=[];
 if(cloudStorage()){
  const saved=JSON.parse((await read('data/documents/summaries.json')).text) as Summary[];
  const byFile=new Map(saved.map(s=>[s.file,s]));
  for(const file of groupFiles) summaries.push(byFile.get(file)??{file,parameters:0,verified:0,pages:0,status:'Unavailable',updated:null});
 }else{
 // Bounded parallel reads; only summaries are returned, never raw extraction rows.
 for(let i=0;i<groupFiles.length;i+=24){summaries.push(...await Promise.all(groupFiles.slice(i,i+24).map(async file=>{
  const target=docKey(file);
  try{
   let rows:Row[];let updated:string|null=null;
   try{const obj=await read(target);rows=obj.text.split('\n').filter(s=>s.trim()).map(s=>JSON.parse(s));updated=obj.updated;}
   catch(e){if(!missing(e))throw e;if(!sample){try{sample=JSON.parse((await read('data/parameters.json')).text) as Row[];}catch(x){if(!missing(x))throw x;sample=[];}}rows=sample.filter(r=>r.File_Name===file);if(!rows.length)throw new Error('Missing extraction');}
   const active=rows.filter(r=>!r.Is_Deleted);const verified=active.filter(r=>r.Verification_Status==='Verified').length;
   const status:Status=active.length>0&&verified===active.length?'All verified':verified>0||rows.some(r=>r.Is_Manual||r.Is_Deleted)?'In progress':'Not started';
   return {file,parameters:active.length,verified,pages:Math.max(0,...rows.map(r=>Number(r.Page_No)||0)),status,updated};
  }catch{return {file,parameters:0,verified:0,pages:0,status:'Unavailable' as Status,updated:null};}
 })))}
 }
 const stats={total:summaries.length,verified:summaries.filter(r=>r.status==='All verified').length,progress:summaries.filter(r=>r.status==='In progress').length,notStarted:summaries.filter(r=>r.status==='Not started').length,unavailable:summaries.filter(r=>r.status==='Unavailable').length};
 const q=(p.get('q')||'').trim().toLowerCase(),status=p.get('status')||'All';
 const filtered=summaries.filter(r=>r.file.toLowerCase().includes(q)&&(status==='All'||r.status===status));
 const size=25,totalPages=Math.max(1,Math.ceil(filtered.length/size)),requested=Number(p.get('page')||1),page=Math.min(totalPages,Math.max(1,Number.isFinite(requested)?Math.floor(requested):1));
 return NextResponse.json({counts,stats,rows:filtered.slice((page-1)*size,page*size),total:filtered.length,page,totalPages,unclassified:files.filter(f=>dataset(f)==='UNCLASSIFIED')});
}catch(e){return NextResponse.json({error:String(e)},{status:500});}}
