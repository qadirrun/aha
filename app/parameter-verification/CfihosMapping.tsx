"use client";

import { useState, useRef, useEffect } from "react";

import { sourceFingerprint, type SavedMapping } from "../../lib/cfihos-storage";
import type { Match, Candidate, Property } from "../../lib/cfihos-matcher";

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
  const selection=(r:T)=>selections[r.id]?.fingerprint===fingerprint(r)?selections[r.id]:undefined;
  const confirmedCount=active.filter(r=>selection(r)?.confirmed).length;
  const [loaded,setLoaded]=useState(false);
  const [revision,setRevision]=useState<string|null>(null);
  const [baseline,setBaseline]=useState("[]");
  const [savingMappings,setSavingMappings]=useState(false);
  const [storageMessage,setStorageMessage]=useState("");
  const [reload,setReload]=useState(0);
  const serialize=(items:{id:string;code:string;fingerprint:string}[])=>JSON.stringify(items.map(({id,code,fingerprint})=>({id,code,fingerprint})).sort((a,b)=>a.id.localeCompare(b.id)));
  const payload=active.flatMap(r=>{const chosen=selection(r);return chosen?.confirmed?[{id:r.id,code:chosen.property.code,fingerprint:chosen.fingerprint}]:[];});
  const mappingDirty=loaded&&serialize(payload)!==baseline;
  useEffect(()=>{
    if(!filename)return;
    const controller=new AbortController();setLoaded(false);setStorageMessage("Loading saved mappings…");
    (async()=>{try{const res=await fetch(`/api/cfihos/mappings?file=${encodeURIComponent(filename)}`,{cache:"no-store",signal:controller.signal});const body=await res.json();if(!res.ok||!Array.isArray(body.mappings))throw new Error(body.error||"Load failed");if(controller.signal.aborted)return;
      const items:SavedMapping[]=body.mappings;setSelections(Object.fromEntries(items.map(m=>[m.id,{property:m.property,confirmed:true,fingerprint:m.fingerprint}])));setRevision(body.revision);setBaseline(serialize(items));setLoaded(true);setStorageMessage(body.staleCount?`${body.staleCount} outdated mappings require review.`:"Saved mappings loaded.");
    }catch(e){if(!controller.signal.aborted)setStorageMessage(String(e));}})();return()=>controller.abort();
  },[filename,reload]);
  useEffect(()=>{const handler=(e:BeforeUnloadEvent)=>{if(mappingDirty||savingMappings){e.preventDefault();e.returnValue="";}};window.addEventListener("beforeunload",handler);return()=>window.removeEventListener("beforeunload",handler);},[mappingDirty,savingMappings]);
  async function persist(){
    if(!loaded||!mappingDirty||sourceDirty||savingMappings||lock.current)return;
    lock.current=true;setSavingMappings(true);setStorageMessage("Saving mappings…");
    try{const res=await fetch("/api/cfihos/mappings",{method:"PUT",headers:{"Content-Type":"application/json"},body:JSON.stringify({file:filename,revision,mappings:payload})});const body=await res.json();if(!res.ok||!Array.isArray(body.mappings))throw new Error(body.error||"Save failed");setRevision(body.revision);setBaseline(serialize(body.mappings));setStorageMessage("Mappings saved successfully.");}catch(e){setStorageMessage(String(e));}finally{lock.current=false;setSavingMappings(false);}
  }

  function choose(r:T,p:Property,candidate?:Candidate){if(!loaded||savingMappings)return;setSelections(old=>({...old,[r.id]:{property:p,candidate,confirmed:false,fingerprint:fingerprint(r)}}));setManual(null);}
  function clear(r:T){if(!loaded||savingMappings)return;setSelections(old=>{const next={...old};delete next[r.id];return next;});}
  useEffect(()=>{if(!manual||lookup.trim().length<2){setFound([]);setLookupStatus("");return;}const controller=new AbortController();setFound([]);setLookupStatus("Searching…");const timer=setTimeout(async()=>{try{const res=await fetch(`/api/cfihos?q=${encodeURIComponent(lookup.trim())}`,{signal:controller.signal});const body=await res.json();if(!res.ok||!Array.isArray(body.properties))throw new Error("Search failed");if(!controller.signal.aborted){setFound(body.properties);setLookupStatus(`${body.properties.length} of ${body.total} results`);}}catch(e){if(!controller.signal.aborted)setLookupStatus(String(e));}},250);return()=>{clearTimeout(timer);controller.abort();};},[manual,lookup]);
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
  const visible = active.filter(row => (statusFilter==="all"||(statusFilter==="confirmed"?!!selection(row)?.confirmed:statusFilter==="pending"?!selection(row)?.confirmed:!selection(row)&&!byId.get(row.id)?.candidates.length)) && [selection(row)?.property.name,selection(row)?.property.code,row.Parameter, ...(byId.get(row.id)?.candidates.flatMap(c=>[c.name,c.code])||[]), row.Section, row.Condition, row.Tag_No, row.Value, row.Unit, ...(row.Table_Headers || []), ...(row.Table_Values || [])].join(" ").toLowerCase().includes(query.trim().toLowerCase()));
  function valueText(row: T) {
    if (!row.Table_ID) return [row.Value, row.Unit].filter(Boolean).join(" ") || "—";
    if (row.Table_Shared) return [row.Table_Values?.[0], row.Unit].filter(Boolean).join(" ") || "—";
    return (row.Table_Headers || []).map((header, i) => `${header}: ${[row.Table_Values?.[i], row.Unit].filter(Boolean).join(" ") || "—"}`).join(" · ") || "—";
  }
  return <div className="cfm">
    <style>{`
      .cfm{color:#171717;min-width:0;font-size:13px;display:flex;flex-direction:column;flex:1}
      .cfm-head{display:flex;justify-content:space-between;align-items:center;gap:12px;padding:16px 14px;flex-wrap:wrap}
      .cfm-title{font-size:16px;font-weight:650;margin:0 0 4px}
      .cfm-muted{color:#737373;font-size:12px;line-height:1.5}
      .cfm-action{border:1px solid #e5e5e5;border-radius:999px;padding:8px 14px;background:#171717;color:white;font:inherit}
      .cfm-action:disabled{background:#f5f5f5;color:#737373;cursor:not-allowed}
      .cfm-notice{margin:0 14px 12px;padding:10px 12px;background:#fafafa;border:1px solid #e5e5e5;border-radius:7px;color:#525252;font-size:12px;line-height:1.5}
      .cfm-search{margin:0 14px 12px;padding:9px 11px;border:1px solid #d4d4d4;border-radius:7px;background:white;font:inherit;color:inherit;min-width:0}
      .cfm-grid{display:grid;grid-template-columns:minmax(0,1.2fr) minmax(0,1fr) 65px 20px;gap:10px;align-items:center;text-align:left}
      .cfm-columns{background:#f5f5f5;color:#525252;font-size:11px;font-weight:600;padding:10px 14px}
      .cfm-list{max-height:65vh;overflow:auto;min-height:100px}
      .cfm-record{border-bottom:1px solid #ededed}
      .cfm-row{width:100%;padding:12px 14px;border:0;background:white;color:inherit;font:inherit;cursor:pointer}
      .cfm-row:hover,.cfm-row[aria-expanded=true]{background:#fafafa}
      .cfm-row:focus-visible,.cfm-search:focus-visible{outline:2px solid #737373;outline-offset:-2px}
      .cfm-name{font-weight:600;overflow-wrap:anywhere;display:block;margin-bottom:4px}
      .cfm-value{display:block;font-size:12px;color:#737373;overflow-wrap:anywhere;line-height:1.5}
      .cfm-detail{margin:0 14px 12px;background:#fafafa;border:1px solid #e5e5e5;border-radius:8px;padding:14px;display:grid;gap:12px}
      .cfm-details-grid{display:grid;grid-template-columns:1fr 1fr;gap:12px}
      .cfm-detail dt{font-size:11px;color:#737373;margin-bottom:4px}.cfm-detail dd{margin:0;overflow-wrap:anywhere;line-height:1.5}
      .cfm-detail dl{margin:0}.cfm-footer{padding:12px 14px;color:#737373;font-size:11px;border-top:1px solid #ededed}
      .cfm-locate{justify-self:end;border:1px solid #d4d4d4;border-radius:999px;background:white;padding:7px 12px;color:#171717;cursor:pointer;font:inherit;font-size:12px}
      @media(max-width:520px){.cfm-grid{grid-template-columns:minmax(0,1fr) minmax(0,1fr) 48px 14px;gap:6px}.cfm-row,.cfm-columns{padding-left:8px;padding-right:8px}}
      .cfm-tools{display:flex;gap:8px;margin:0 14px 12px;flex-wrap:wrap}.cfm-tools .cfm-search{margin:0;flex:1}.cfm-tools select,.cfm-detail input{border:1px solid #d4d4d4;border-radius:7px;padding:8px;background:white;color:inherit;font:inherit}.cfm-choice{display:block;width:100%;text-align:left;background:white;border:1px solid #e5e5e5;border-radius:7px;padding:10px;margin-top:6px;color:inherit;font:inherit;cursor:pointer}.cfm-choice:hover,.cfm-choice[aria-pressed=true]{border-color:#171717}.cfm-choice p{margin:4px 0;font-size:12px;line-height:1.5}.cfm-buttons{display:flex;gap:8px;justify-content:flex-end;flex-wrap:wrap}.cfm-action{cursor:pointer}
    `}</style>
    <div className="cfm-head"><div><h2 className="cfm-title">Property mapping</h2><div className="cfm-muted">{active.length} parameters · {confirmedCount} confirmed</div></div><div className="cfm-buttons"><button type="button" className="cfm-locate" disabled={!loaded||!mappingDirty||sourceDirty||savingMappings||busy} onClick={()=>void persist()}>{savingMappings?"Saving…":"Save mapping"}</button><button type="button" className="cfm-action" disabled={!loaded||busy||savingMappings||!active.length} onClick={()=>void runMatching()}>{busy?"Matching…":"Run matching"}</button></div></div>
    <div className="cfm-notice" role="status">{sourceDirty?"Save extracted parameters before saving mappings. ":""}{storageMessage}{mappingDirty?" · Unsaved confirmations":""}{!loaded&&filename&&<button type="button" className="cfm-locate" onClick={()=>setReload(v=>v+1)}>Retry load</button>}</div>
    <div className="cfm-notice" role="status">{error || (busy?"Comparing parameter names against the reference masterlist…":matches.length?`${matches.filter(m=>m.status==="suggested").length} suggested · ${matches.filter(m=>m.status==="review").length} need review · ${matches.filter(m=>m.status==="unmatched").length} unmatched. Scores are lexical similarity, not probabilities. Confirm mappings before saving.`:result?"Source changed. Run matching again.":"Run matching to generate suggestions from the CFIHOS property masterlist.")}</div>
    <div className="cfm-tools"><input className="cfm-search" aria-label="Search source parameters" placeholder="Search parameters, properties or codes…" value={query} onChange={e => setQuery(e.target.value)} /><select aria-label="Mapping status" value={statusFilter} onChange={e=>setStatusFilter(e.target.value)}><option value="all">All</option><option value="pending">Pending</option><option value="confirmed">Confirmed</option><option value="unmatched">No mapping</option></select></div>
    <div className="cfm-grid cfm-columns"><span>Extracted parameter</span><span>CFIHOS property</span><span>Similarity</span><span /></div>
    <div className="cfm-list">
      {visible.map(row => {
        const isOpen = expanded === row.id;
        const match=byId.get(row.id);const chosen=selection(row);const top=chosen?.property||match?.candidates[0];const scored=chosen?chosen.candidate:match?.candidates[0];
        return <div key={row.id} className="cfm-record">
          <button type="button" className="cfm-grid cfm-row" aria-expanded={isOpen} onClick={() => { setExpanded(isOpen ? null : row.id);setManual(null); if (!isOpen) onLocate(row); }}>
            <span><span className="cfm-name">{row.Parameter || "Unnamed parameter"}</span><span className="cfm-value">{valueText(row)}</span></span>
            <span><span className="cfm-name">{top?.name||(match?"No match":"Not mapped")}</span>{top&&<span className="cfm-value">{chosen?.confirmed?"Confirmed":chosen?"Selected — pending":match?.status==="review"?"Needs review":"Suggested"}</span>}</span><span style={{color:match?.status==="suggested"?"#15803d":top?"#b45309":"#737373"}}>{scored?`${scored.score}%`:chosen?"Manual":"—"}</span>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true"><path d={isOpen ? "m6 15 6-6 6 6" : "m6 9 6 6 6-6"} /></svg>
          </button>
          {isOpen && <div className="cfm-detail">
            <dl className="cfm-details-grid">
              <div><dt>Source section</dt><dd>{row.Section || "—"}</dd></div>
              <div><dt>Source page</dt><dd>Page {row.Page_No}</dd></div>
              <div><dt>Equipment tag</dt><dd>{row.Tag_No || "—"}</dd></div>
              <div><dt>Context</dt><dd>{row.Condition || "—"}</dd></div>
              <div><dt>CFIHOS code</dt><dd>{top?.code||"Not assigned"}</dd></div>
              <div><dt>Mapping method</dt><dd>{scored?.method||(chosen?"Manual selection":"—")}</dd></div>
            </dl>
            <dl><dt>Property description</dt><dd className="cfm-muted">{top?.description||"No suggested property definition."}</dd></dl>
            {!!match?.candidates.length && <div><strong>Ranked candidates</strong>{match.candidates.map(c=><button type="button" className="cfm-choice" key={c.code} aria-pressed={top?.code===c.code} onClick={()=>choose(row,c,c)}><strong>{c.name} · {c.score}%</strong><div className="cfm-muted">{c.code}</div><p>{c.description}</p></button>)}</div>}
            {manual===row.id&&<div><strong>Search reference properties</strong><input style={{display:"block",width:"100%",boxSizing:"border-box",marginTop:8}} aria-label="Search reference properties" value={lookup} onChange={e=>setLookup(e.target.value)} placeholder="Property name, code or description"/><div className="cfm-muted" role="status">{lookupStatus||"Enter at least 2 characters"}</div><div style={{maxHeight:260,overflow:"auto"}}>{found.map(p=><button type="button" className="cfm-choice" key={p.code} onClick={()=>choose(row,p)}><strong>{p.name}</strong><div className="cfm-muted">{p.code}</div><p>{p.description}</p></button>)}</div></div>}
            <div className="cfm-buttons"><button type="button" className="cfm-locate" onClick={()=>onLocate(row)}>Locate in PDF</button><button type="button" className="cfm-locate" onClick={()=>{setManual(manual===row.id?null:row.id);setLookup("");setFound([]);}}> {manual===row.id?"Close search":"Change property"}</button>{chosen&&<button type="button" className="cfm-locate" onClick={()=>clear(row)}>Clear selection</button>}<button type="button" className="cfm-action" disabled={!loaded||savingMappings||!top||!!chosen?.confirmed} onClick={()=>{if(top)setSelections(old=>({...old,[row.id]:{property:top,candidate:scored,confirmed:true,fingerprint:fingerprint(row)}}));setManual(null);}}>{chosen?.confirmed?"Confirmed":"Confirm mapping"}</button></div>
          </div>}
        </div>;
      })}
      {!visible.length && <div style={{padding:14}} className="cfm-muted">{active.length ? "No matching parameters." : "No active parameters."}</div>}
    </div>
    <div className="cfm-footer">Showing {visible.length} of {active.length} active parameters · {confirmedCount} confirmed · {mappingDirty?"Unsaved mappings":loaded?"No unsaved confirmations":"Mappings not loaded"}</div>
  </div>;
}
