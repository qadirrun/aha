"use client";

import { useState, useRef, useEffect } from "react";

import { sourceFingerprint, type SavedMapping } from "../../lib/cfihos-storage";
import type { Match, Candidate, Property } from "../../lib/cfihos-matcher";

import { hasUnit } from '../../lib/cfihos-uom';
type Kind = 'property'|'uom';
const keyFor=(id:string,kind:Kind)=>JSON.stringify([id,kind]);
type SourceRow = {
  id: string;
  Parameter: string;
  Value: string;
  Unit: string;
  Section: string;
  Condition: string;
  Page_No: number;
  Tag_No: string;
  Table_Headers?: string[];
  Table_Values?: string[];
  Table_Shared?: boolean;
  Table_ID?: string;
  Is_Deleted?: boolean;
};

export default function CfihosMapping<T extends SourceRow>({ rows, onLocate, filename, sourceDirty }: {
  filename: string;
  sourceDirty: boolean;
  rows: T[];
  onLocate: (row: T) => void;
}) {
  const [kind,setKind]=useState<Kind>('property');
  const [query, setQuery] = useState("");
  const [expanded, setExpanded] = useState<string | null>(null);
  const active = rows.filter(row => !row.Is_Deleted);
  const [result, setResult] = useState<{signature:string;matches:Match[]}|null>(null);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const lock=useRef(false);
  type Selection = {property:Property; candidate?:Candidate; confirmed:boolean; fingerprint:string};
  const [selections,setSelections]=useState<Record<string,Selection>>({});
  const [manual,setManual]=useState<string|null>(null);
  const [lookup,setLookup]=useState("");
  const [found,setFound]=useState<Property[]>([]);
  const [lookupStatus,setLookupStatus]=useState("");
  const [statusFilter,setStatusFilter]=useState("all");
  const fingerprint=(r:T)=>sourceFingerprint(r);
  const selection=(r:T,k:Kind='property')=>selections[keyFor(r.id,k)]?.fingerprint===fingerprint(r)?selections[keyFor(r.id,k)]:undefined;
  const confirmedCount=active.filter(r=>selection(r)?.confirmed&&(!hasUnit(r.Unit)||selection(r,'uom')?.confirmed)).length;
  const [loaded,setLoaded]=useState(false);
  const [revision,setRevision]=useState<string|null>(null);
  const [baseline,setBaseline]=useState("[]");
  const [savingMappings,setSavingMappings]=useState(false);
  const [storageMessage,setStorageMessage]=useState("");
  const [reload,setReload]=useState(0);
  const serialize=(items:{id:string;kind?:Kind;code:string;fingerprint:string}[])=>JSON.stringify(items.map(({id,kind,code,fingerprint})=>({id,kind:kind??'property',code,fingerprint})).sort((a,b)=>keyFor(a.id,a.kind).localeCompare(keyFor(b.id,b.kind))));
  const payload=active.flatMap(r=>(['property','uom'] as Kind[]).flatMap(k=>{const chosen=selection(r,k);return chosen?.confirmed&&(k==='property'||hasUnit(r.Unit))?[{id:r.id,kind:k,code:chosen.property.code,fingerprint:chosen.fingerprint}]:[];}));
  const mappingDirty=loaded&&serialize(payload)!==baseline;
  useEffect(()=>{
    if(!filename)return;
    const controller=new AbortController();setLoaded(false);setStorageMessage("Loading saved mappings…");
    (async()=>{try{const res=await fetch(`/api/cfihos/mappings?file=${encodeURIComponent(filename)}`,{cache:"no-store",signal:controller.signal});const body=await res.json();if(!res.ok||!Array.isArray(body.mappings))throw new Error(body.error||"Load failed");if(controller.signal.aborted)return;
      const items:SavedMapping[]=body.mappings;setSelections(Object.fromEntries(items.map(m=>[keyFor(m.id,m.kind??'property'),{property:m.property,confirmed:true,fingerprint:m.fingerprint}])));setRevision(body.revision);setBaseline(serialize(items));setLoaded(true);setStorageMessage(body.staleCount?`${body.staleCount} outdated mappings require review.`:"Saved mappings loaded.");
    }catch(e){if(!controller.signal.aborted)setStorageMessage(String(e));}})();return()=>controller.abort();
  },[filename,reload]);
  useEffect(()=>{const handler=(e:BeforeUnloadEvent)=>{if(mappingDirty||savingMappings){e.preventDefault();e.returnValue="";}};window.addEventListener("beforeunload",handler);return()=>window.removeEventListener("beforeunload",handler);},[mappingDirty,savingMappings]);
  async function persist(){
    if(!loaded||!mappingDirty||sourceDirty||savingMappings||lock.current)return;
    lock.current=true;setSavingMappings(true);setStorageMessage("Saving mappings…");
    try{const res=await fetch("/api/cfihos/mappings",{method:"PUT",headers:{"Content-Type":"application/json"},body:JSON.stringify({file:filename,revision,mappings:payload})});const body=await res.json();if(!res.ok||!Array.isArray(body.mappings))throw new Error(body.error||"Save failed");setRevision(body.revision);setBaseline(serialize(body.mappings));setStorageMessage("Mappings saved successfully.");}catch(e){setStorageMessage(String(e));}finally{lock.current=false;setSavingMappings(false);}
  }

  function choose(r:T,p:Property,candidate?:Candidate){if(!loaded||savingMappings)return;setSelections(old=>({...old,[keyFor(r.id,kind)]:{property:p,candidate,confirmed:false,fingerprint:fingerprint(r)}}));setManual(null);}
  function clear(r:T){if(!loaded||savingMappings)return;setSelections(old=>{const next={...old};delete next[keyFor(r.id,kind)];return next;});}
  useEffect(()=>{if(!manual||lookup.trim().length<2){setFound([]);setLookupStatus("");return;}const controller=new AbortController();setFound([]);setLookupStatus("Searching…");const timer=setTimeout(async()=>{try{const res=await fetch(`/api/cfihos?q=${encodeURIComponent(lookup.trim())}&kind=${kind}`,{signal:controller.signal});const body=await res.json();if(!res.ok||!Array.isArray(body.properties))throw new Error("Search failed");if(!controller.signal.aborted){setFound(body.properties);setLookupStatus(`${body.properties.length} of ${body.total} results`);}}catch(e){if(!controller.signal.aborted)setLookupStatus(String(e));}},250);return()=>{clearTimeout(timer);controller.abort();};},[manual,lookup,kind]);
  const source=active.map(({id,Parameter,Section,Condition,Unit,Table_Headers})=>({id,Parameter,Section,Condition,Unit,Table_Headers}));
  const signature=JSON.stringify(source);
  const matches=result?.signature===signature?result.matches:[];
  const byId=new Map(matches.map(m=>[m.id,m]));
  async function runMatching(){
    if(lock.current||!source.length)return;
    lock.current=true;setBusy(true);setError("");
    try{const all:Match[]=[];for(let i=0;i<source.length;i+=100){
      const res=await fetch("/api/cfihos",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({rows:source.slice(i,i+100)})});
      const body=await res.json();if(!res.ok||!Array.isArray(body.matches))throw new Error(body.error||"Matching failed");all.push(...body.matches);
    }setResult({signature,matches:all});}catch(e){setError(String(e));}finally{lock.current=false;setBusy(false);}
  }
  const complete=(r:T)=>!!selection(r)?.confirmed&&(!hasUnit(r.Unit)||!!selection(r,'uom')?.confirmed);
  const visible = active.filter(row => (statusFilter==="all"||(statusFilter==="confirmed"?complete(row):statusFilter==="pending"?!complete(row):(!selection(row)&&!byId.get(row.id)?.candidates.length)||(hasUnit(row.Unit)&&!selection(row,'uom')&&!byId.get(row.id)?.unitCandidates?.length))) && [selection(row)?.property.name,selection(row)?.property.code,selection(row,'uom')?.property.name,selection(row,'uom')?.property.code,...(byId.get(row.id)?.unitCandidates?.flatMap(c=>[c.name,c.code])||[]),row.Parameter, ...(byId.get(row.id)?.candidates.flatMap(c=>[c.name,c.code])||[]), row.Section, row.Condition, row.Tag_No, row.Value, row.Unit, ...(row.Table_Headers || []), ...(row.Table_Values || [])].join(" ").toLowerCase().includes(query.trim().toLowerCase()));
  function valueText(row: T) {
    if (!row.Table_ID) return [row.Value, row.Unit].filter(Boolean).join(" ") || "—";
    if (row.Table_Shared) return [row.Table_Values?.[0], row.Unit].filter(Boolean).join(" ") || "—";
    return (row.Table_Headers || []).map((header, i) => `${header}: ${[row.Table_Values?.[i], row.Unit].filter(Boolean).join(" ") || "—"}`).join(" · ") || "—";
  }
  return <div className="cfm">
    <style>{`
      .cfm{color:#171717;min-width:0;font-size:14px;display:flex;flex-direction:column;flex:1;background:white;container-type:inline-size}
      .cfm-head{display:flex;justify-content:space-between;align-items:center;gap:16px;padding:22px 20px 16px;flex-wrap:wrap}
      .cfm-title{font-size:20px;font-weight:650;letter-spacing:-.025em;margin:0 0 6px}
      .cfm-muted,.cfm-value{color:#737373;font-size:12px;line-height:1.6;overflow-wrap:anywhere}
      .cfm button,.cfm input,.cfm select{font:inherit;box-sizing:border-box}
      .cfm button{cursor:pointer}.cfm button:disabled{opacity:.45;cursor:not-allowed}
      .cfm-action,.cfm-locate{border:1px solid #171717;border-radius:999px;padding:10px 16px;background:#171717;color:white;font-weight:500;min-height:38px}
      .cfm-locate{background:white;color:#262626;border-color:#dedede}.cfm-locate:hover:not(:disabled){background:#f5f5f5}
      .cfm-action:hover:not(:disabled){background:#333}
      .cfm-notice{margin:0 20px 14px;color:#525252;font-size:12px;line-height:1.6;display:flex;gap:8px;align-items:center;flex-wrap:wrap}
      .cfm-notice.error{color:#b91c1c}.cfm-notice.attention{color:#92400e}
      .cfm-tools{display:flex;gap:10px;margin:0 20px 18px;flex-wrap:wrap}
      .cfm-search,.cfm-tools select,.cfm-lookup{padding:11px 12px;border:1px solid #dedede;border-radius:9px;background:white;color:inherit;min-width:0}
      .cfm-search{flex:1 1 180px}.cfm-lookup{width:100%;margin:12px 0 6px}
      .cfm-grid{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.3fr) minmax(0,1fr) 18px;gap:14px;align-items:center;text-align:left}
      .cfm-columns{background:#f5f5f5;color:#666;font-size:11px;font-weight:600;letter-spacing:.04em;text-transform:uppercase;padding:13px 20px;border-radius:8px;margin:0 12px}
      .cfm-list{max-height:65vh;overflow:auto;min-height:100px;padding:0 12px}
      .cfm-record{border-bottom:1px solid #eee}
      .cfm-row{width:100%;min-height:76px;padding:16px 8px;border:0;background:white;color:inherit;border-radius:8px}
      .cfm-row:hover,.cfm-row[aria-expanded=true]{background:#f8f8f8}
      .cfm button:focus-visible,.cfm input:focus-visible,.cfm select:focus-visible{outline:2px solid #737373;outline-offset:2px}
      .cfm-name{font-weight:600;overflow-wrap:anywhere;display:block;line-height:1.5}
      .cfm-code{display:block;color:#646464;font-size:12px;line-height:1.6;overflow-wrap:anywhere;font-variant-numeric:tabular-nums;margin-top:4px}
      .cfm-value{display:block;margin-top:4px}.cfm-confirmed{display:block;color:#15803d;font-size:12px;margin-top:5px}
      .cfm-score{font-weight:600;font-variant-numeric:tabular-nums;white-space:nowrap;text-align:right}
      .cfm-detail{margin:8px 4px 20px;background:#f8f8f8;border:1px solid #e8e8e8;border-radius:12px;padding:18px;display:grid;gap:16px}
      .cfm-detail-heading{display:flex;justify-content:space-between;align-items:center;gap:12px;font-weight:600}
      .cfm-candidates{display:grid;gap:10px}
      .cfm-choice{display:block;width:100%;text-align:left;background:white;border:1px solid #dedede;border-radius:10px;padding:16px;color:inherit}
      .cfm-choice:hover:not(:disabled){border-color:#737373}.cfm-choice[aria-pressed=true]{border-color:#171717;box-shadow:inset 0 0 0 1px #171717}
      .cfm-choice-head{display:flex;align-items:flex-start;gap:12px}.cfm-rank{flex:none;width:28px;height:28px;background:#f1f1f1;border-radius:7px;display:grid;place-items:center;color:#525252;font-size:12px;font-weight:600}
      .cfm-choice-main{flex:1;min-width:0}.cfm-choice p,.cfm-selected p{margin:12px 0 0;font-size:13px;line-height:1.65;color:#525252;overflow-wrap:anywhere;white-space:pre-wrap}
      .cfm-selected{padding:16px;border:1px solid #dedede;background:white;border-radius:10px}
      .cfm-buttons{display:flex;gap:8px;justify-content:flex-end;align-items:center;flex-wrap:wrap}
      .cfm-detail-actions{display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap}
      .cfm-link{border:0;background:transparent;color:#525252;padding:8px 0;text-decoration:underline;text-underline-offset:3px}
      .cfm-footer{padding:16px 20px;color:#737373;font-size:12px;display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap}
      @container(max-width:440px){.cfm-grid{grid-template-columns:minmax(0,1fr) minmax(0,1.2fr) minmax(0,1fr) 14px;gap:7px}.cfm-head{padding:16px 12px}.cfm-tools,.cfm-notice{margin-left:12px;margin-right:12px}.cfm-detail{padding:12px}.cfm-choice{padding:12px}.cfm-columns{padding:12px 8px}.cfm-choice-head{gap:8px}}
    `}</style>
    <div className="cfm-head">
      <div><h2 className="cfm-title">Property &amp; UOM mapping</h2><div className="cfm-muted">{confirmedCount} of {active.length} parameters confirmed</div></div>
      <div className="cfm-buttons">
        <button type="button" className="cfm-locate" title="Save mapping" aria-label="Save mapping" disabled={!loaded||!mappingDirty||sourceDirty||savingMappings||busy} onClick={()=>void persist()}>{savingMappings?"Saving…":<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true"><path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h12l4 4v12a2 2 0 0 1-2 2ZM7 3v6h10V3M7 21v-8h10v8"/></svg>}</button>
        <button type="button" className="cfm-action" disabled={!loaded||busy||savingMappings||!active.length} onClick={()=>void runMatching()}>{busy?"Matching…":"Run matching"}</button>
      </div>
    </div>
    {(sourceDirty||!loaded||mappingDirty||savingMappings||(storageMessage&&storageMessage!=="Saved mappings loaded."))&&<div className={`cfm-notice ${sourceDirty||mappingDirty?"attention":""}`} role="status">{sourceDirty?"Save extracted parameters before saving mappings. ":""}{storageMessage!=="Saved mappings loaded."&&storageMessage}{mappingDirty?" · Unsaved confirmations":""}{!loaded&&filename&&<button type="button" className="cfm-link" onClick={()=>setReload(v=>v+1)}>Retry load</button>}</div>}
    {(error||busy||(result&&!matches.length))&&<div className={`cfm-notice ${error?"error":""}`} role="status">{error||(busy?"Matching parameters…":"Source changed. Run matching again.")}</div>}
    <div className="cfm-tools"><input className="cfm-search" aria-label="Search parameters, properties or codes" placeholder="Search parameters, properties or codes…" value={query} onChange={e=>setQuery(e.target.value)}/><select aria-label="Mapping status" value={statusFilter} onChange={e=>setStatusFilter(e.target.value)}><option value="all">All parameters</option><option value="pending">Pending</option><option value="confirmed">Confirmed</option><option value="unmatched">No mapping</option></select></div>
    <div className="cfm-grid cfm-columns"><span>Parameter</span><span>CFIHOS property / code</span><span>CFIHOS UOM / code</span><span/></div>
    <div className="cfm-list">
      {visible.map(row=>{
        const isOpen=expanded===row.id;
        const match=byId.get(row.id);
        const candidates=kind==='uom'?(match?.unitCandidates||[]):(match?.candidates||[]);
        const chosen=selection(row,kind);const top=chosen?.property||candidates[0];
        const scored=chosen?(chosen.candidate||candidates.find(c=>c.code===chosen.property.code)):candidates[0];
        const summary=(k:Kind)=>{const c=selection(row,k);const list=k==='property'?match?.candidates:match?.unitCandidates;const p=c?.property||list?.[0];const sc=c?(c.candidate||list?.find(x=>x.code===c.property.code)):list?.[0];return <span><span className="cfm-name">{k==='uom'&&!hasUnit(row.Unit)?'Not applicable':p?.name||(match?'No match':'Not mapped')}</span>{p&&<span className="cfm-code">{p.code}</span>}<span className="cfm-score" style={{color:scoreColor(sc?.score)}}>{sc?`${sc.score}%`:'—'}</span>{c?.confirmed&&<span className="cfm-confirmed">✓ Confirmed</span>}</span>;};
        const scoreColor=(score:number|undefined)=>score===undefined?"#737373":score>=85?"#15803d":"#b45309";
        return <div key={row.id} className="cfm-record">
          <button type="button" className="cfm-grid cfm-row" aria-expanded={isOpen} onClick={()=>{setExpanded(isOpen?null:row.id);setManual(null);setKind('property');if(!isOpen)onLocate(row);}}>
            <span><span className="cfm-name">{row.Parameter||"Unnamed parameter"}</span><span className="cfm-value">{valueText(row)}</span>{row.Condition&&<span className="cfm-value">{row.Condition}</span>}</span>
            {summary('property')}{summary('uom')}
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#737373" strokeWidth="1.7" aria-hidden="true"><path d={isOpen?"m6 15 6-6 6 6":"m6 9 6 6 6-6"}/></svg>
          </button>
          {isOpen&&<div className="cfm-detail">
            <div className="cfm-buttons" style={{justifyContent:'flex-start'}}>{(['property','uom'] as Kind[]).map(k=><button key={k} type="button" className={kind===k?'cfm-action':'cfm-locate'} aria-pressed={kind===k} disabled={k==='uom'&&!hasUnit(row.Unit)} onClick={()=>{setKind(k);setManual(null);setLookup('');setFound([]);}}>{k==='property'?'Property':'UOM'}</button>)}</div>
            <div className="cfm-detail-heading"><span>Ranked {kind==='uom'?'UOM':'property'} candidates</span><span className="cfm-muted">{candidates.length} suggestions</span></div>
            {chosen&&!candidates.some(c=>c.code===chosen.property.code)&&<div className="cfm-selected"><div className="cfm-muted">{chosen.confirmed?"Confirmed mapping":"Selected mapping"}</div><span className="cfm-name">{chosen.property.name}</span><span className="cfm-code">{chosen.property.code}</span><p>{chosen.property.description||"No description available."}</p></div>}
            <div className="cfm-candidates">
              {candidates.map((c,i)=><button type="button" key={c.code} className="cfm-choice" aria-pressed={top?.code===c.code} disabled={!loaded||savingMappings} onClick={()=>{if(top?.code!==c.code||!chosen)choose(row,c,c);}}>
                <div className="cfm-choice-head"><span className="cfm-rank">{i+1}</span><span className="cfm-choice-main"><span className="cfm-name">{c.name}</span><span className="cfm-code">{c.code}</span></span><span className="cfm-score" style={{color:scoreColor(c.score)}}>{c.score}%</span><span aria-hidden="true" style={{fontSize:18,color:top?.code===c.code?"#171717":"#bdbdbd"}}>{top?.code===c.code?"◉":"○"}</span></div>
                <p>{c.description||"No description available."}</p>
              </button>)}
              {!candidates.length&&!chosen&&<div className="cfm-muted">{match?"No suitable candidate found. Search the reference masterlist.":"Run matching to see suggestions, or search manually."}</div>}
            </div>
            {manual===row.id&&<div><strong>Find another {kind==='uom'?'unit':'property'}</strong><input className="cfm-lookup" aria-label={kind==='uom'?"Search reference units":"Search reference properties"} value={lookup} onChange={e=>setLookup(e.target.value)} placeholder={kind==='uom'?"Unit name, code or description":"Property name, code or description"}/><div className="cfm-muted" role="status">{lookupStatus||"Enter at least 2 characters"}</div><div className="cfm-candidates" style={{maxHeight:320,overflow:"auto",marginTop:10}}>{found.map(p=><button type="button" className="cfm-choice" key={p.code} disabled={!loaded||savingMappings} onClick={()=>choose(row,p)}><span className="cfm-name">{p.name}</span><span className="cfm-code">{p.code}</span><p>{p.description||"No description available."}</p></button>)}</div></div>}
            <div className="cfm-detail-actions"><button type="button" className="cfm-link" onClick={()=>{setManual(manual===row.id?null:row.id);setLookup("");setFound([]);}}>{manual===row.id?"Close search":kind==='uom'?"Find another unit":"Find another property"}</button><div className="cfm-buttons">{chosen&&<button type="button" className="cfm-locate" disabled={!loaded||savingMappings} onClick={()=>clear(row)}>Clear</button>}<button type="button" className="cfm-action" disabled={!loaded||savingMappings||!top||!!chosen?.confirmed} onClick={()=>{if(top)setSelections(old=>({...old,[keyFor(row.id,kind)]:{property:top,candidate:scored,confirmed:true,fingerprint:fingerprint(row)}}));setManual(null);}}>{chosen?.confirmed?"Confirmed ✓":kind==='uom'?"Confirm UOM":"Confirm property"}</button></div></div>
          </div>}
        </div>;
      })}
      {!visible.length&&<div className="cfm-muted" style={{padding:24}}>{active.length?"No matching parameters.":"No active parameters."}</div>}
    </div>
    <div className="cfm-footer"><span>{visible.length} of {active.length} parameters · {confirmedCount} confirmed</span><span>{mappingDirty?"Unsaved confirmations":loaded?"No unsaved confirmations":"Mappings not loaded"}</span></div>
  </div>;
}
