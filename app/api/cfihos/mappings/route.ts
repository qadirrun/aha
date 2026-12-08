import { NextResponse } from 'next/server';
import masterlist from '../../../../data/cfihos/masterlist.json';
import { read, save, missing, cloudStorage, docKey } from '../../../../lib/storage';
import { sourceFingerprint, type SavedMapping } from '../../../../lib/cfihos-storage';
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
type Row = Record<string, unknown> & {id:string;File_Name:string};
import units from '../../../../data/cfihos/uom.json';
import {hasUnit} from '../../../../lib/cfihos-uom';
const uoms = new Map(units.map(p=>[p.code,p]));
const properties = new Map(masterlist.map(p=>[p.code,p]));
const mappingKey = (file:string)=>docKey(file).replace('data/documents/','data/cfihos/mappings/').replace(/\.jsonl$/,'.json');
const reply=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{'Cache-Control':'no-store'}});
async function sourceRows(file:string):Promise<Row[]> {
  try { return (await read(docKey(file))).text.split('\n').filter(Boolean).map(s=>JSON.parse(s)); }
  catch(e){if(!missing(e)||cloudStorage())throw e;return (JSON.parse((await read('data/parameters.json')).text) as Row[]).filter(r=>r.File_Name===file);}
}
async function existing(file:string):Promise<{revision:string|null;mappings:SavedMapping[]}> {
  try {const obj=JSON.parse((await read(mappingKey(file))).text);if(obj.file!==file||!Array.isArray(obj.mappings)||typeof obj.revision!=='string')throw new Error('Invalid mapping record');return obj;}
  catch(e){if(!missing(e))throw e;return {revision:null,mappings:[]};}
}
function activeRows(rows:Row[]){return new Map(rows.filter(r=>!r.Is_Deleted).map(r=>[r.id,r]));}
function currentMappings(items:SavedMapping[],rows:Row[]){const active=activeRows(rows);return items.flatMap(m=>{const r=active.get(m.id),property=(m.kind==='uom'?uoms:properties).get(m.code);return r&&property&&(m.kind!=='uom'||hasUnit(String(r.Unit??'')))&&sourceFingerprint(r)===m.fingerprint?[{...m,kind:m.kind??'property',property}]:[];});}
export async function GET(req:Request){
  const file=new URL(req.url).searchParams.get('file');if(!file)return reply({error:'Document required'},400);
  try{const rows=await sourceRows(file);if(!rows.length)return reply({error:'Unknown document'},404);const old=await existing(file);const mappings=currentMappings(old.mappings,rows);return reply({revision:old.revision,mappings,staleCount:old.mappings.length-mappings.length});}
  catch(e){console.error('CFIHOS load',e);return reply({error:missing(e)?'Document not found':'Unable to load mappings'},missing(e)?404:500);}
}
export async function PUT(req:Request){
  try{
    const body=await req.json();const {file,revision,mappings}=body??{};
    if(typeof file!=='string'||!file||file.length>1024||!(revision===null||typeof revision==='string')||!Array.isArray(mappings)||mappings.length>20000)return reply({error:'Invalid mapping request'},400);
    const rows=await sourceRows(file);if(!rows.length)return reply({error:'Unknown document'},404);
    const active=activeRows(rows);const old=await existing(file);
    if(old.revision!==revision)return reply({error:'Mappings changed in another session. Reload before saving.'},409);
    const seen=new Set<string>();const next:SavedMapping[]=[];
    for(const m of mappings){if(!m||typeof m.id!=='string'||typeof m.code!=='string'||typeof m.fingerprint!=='string'||(m.kind!==undefined&&m.kind!=='property'&&m.kind!=='uom')||seen.has(JSON.stringify([m.id,m.kind??'property'])))return reply({error:'Invalid or duplicate mapping'},400);
      const r=active.get(m.id),property=(m.kind==='uom'?uoms:properties).get(m.code);if(!property)return reply({error:'Unknown CFIHOS code'},400);if(!r||(m.kind==='uom'&&!hasUnit(String(r.Unit??'')))||sourceFingerprint(r)!==m.fingerprint)return reply({error:'Source parameters changed. Save OCR changes and review mappings again.'},409);
      seen.add(JSON.stringify([m.id,m.kind??'property']));next.push({id:m.id,kind:m.kind??'property',code:m.code,fingerprint:m.fingerprint,property});
    }
    const record={file,revision:crypto.randomUUID(),updated:new Date().toISOString(),schemaVersion:2,mappings:next};
    await save(mappingKey(file),JSON.stringify(record));return reply({revision:record.revision,mappings:next});
  }catch(e){console.error('CFIHOS save',e);return reply({error:missing(e)?'Document not found':'Unable to save mappings'},missing(e)?404:500);}
}
