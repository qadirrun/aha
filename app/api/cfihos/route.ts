import { NextResponse } from 'next/server';
import masterlist from '../../../data/cfihos/masterlist.json';
import { createMatcher, type Source } from '../../../lib/cfihos-matcher';
import units from '../../../data/cfihos/uom.json';
import {createUnitMatcher} from '../../../lib/cfihos-uom';
const match=createMatcher(masterlist);
const matchUnit=createUnitMatcher(units);
export async function POST(request:Request){
 try{
  const body=await request.json();
  if(!Array.isArray(body?.rows)||body.rows.length>500)return NextResponse.json({error:'Expected up to 500 rows per request.'},{status:400});
  const ids=new Set<string>();
  for(const r of body.rows){
   if(!r||typeof r.id!=='string'||!r.id||ids.has(r.id)||typeof r.Parameter!=='string'||r.Parameter.length>1000||['Section','Condition','Unit'].some(k=>r[k]!=null&&(typeof r[k]!=='string'||r[k].length>2000))||(r.Table_Headers!=null&&(!Array.isArray(r.Table_Headers)||r.Table_Headers.length>100||r.Table_Headers.some((h:unknown)=>typeof h!=='string'||h.length>1000))))return NextResponse.json({error:'Invalid source row.'},{status:400});
   ids.add(r.id);
  }
  return NextResponse.json({matches:body.rows.map((r:Source)=>({...match(r),unitCandidates:matchUnit(r.Unit)})),referenceCount:masterlist.length,version:'v1-lexical'});
 }catch{return NextResponse.json({error:'Unable to process mapping request.'},{status:400});}
}

export async function GET(request:Request){
 const q=(new URL(request.url).searchParams.get('q')||'').trim().toLowerCase();
 if(q.length<2||q.length>200)return NextResponse.json({properties:[]});
 const terms=q.split(/\s+/);
 const catalog=new URL(request.url).searchParams.get('kind')==='uom'?units:masterlist;
 const properties=catalog.filter(p=>terms.every(t=>`${p.code} ${p.name} ${p.description}`.toLowerCase().includes(t))).sort((a,b)=>Number(b.name.toLowerCase().includes(q)||b.code.toLowerCase()===q)-Number(a.name.toLowerCase().includes(q)||a.code.toLowerCase()===q)||a.name.localeCompare(b.name));
 return NextResponse.json({properties:properties.slice(0,30),total:properties.length});
}
