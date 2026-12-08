"use client";

import { useState } from "react";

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

export default function CfihosMapping<T extends SourceRow>({ rows, onLocate }: {
  rows: T[];
  onLocate: (row: T) => void;
}) {
  const [query, setQuery] = useState("");
  const [expanded, setExpanded] = useState<string | null>(null);
  const active = rows.filter(row => !row.Is_Deleted);
  const visible = active.filter(row => [row.Parameter, row.Section, row.Condition, row.Tag_No, row.Value, row.Unit, ...(row.Table_Headers || []), ...(row.Table_Values || [])].join(" ").toLowerCase().includes(query.trim().toLowerCase()));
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
    `}</style>
    <div className="cfm-head"><div><h2 className="cfm-title">Property mapping</h2><div className="cfm-muted">{active.length} parameters · 0 mapped</div></div><button type="button" className="cfm-action" disabled title="Available after the reference masterlist is connected">Run matching</button></div>
    <div className="cfm-notice" role="status">Reference masterlist not connected yet. Source parameters are ready for mapping; no predictions have been generated.</div>
    <input className="cfm-search" aria-label="Search source parameters" placeholder="Search parameters, sections or values…" value={query} onChange={e => setQuery(e.target.value)} />
    <div className="cfm-grid cfm-columns"><span>Extracted parameter</span><span>CFIHOS property</span><span>Similarity</span><span /></div>
    <div className="cfm-list">
      {visible.map(row => {
        const isOpen = expanded === row.id;
        return <div key={row.id} className="cfm-record">
          <button type="button" className="cfm-grid cfm-row" aria-expanded={isOpen} onClick={() => { setExpanded(isOpen ? null : row.id); if (!isOpen) onLocate(row); }}>
            <span><span className="cfm-name">{row.Parameter || "Unnamed parameter"}</span><span className="cfm-value">{valueText(row)}</span></span>
            <span className="cfm-muted">Not mapped</span><span className="cfm-muted">—</span>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true"><path d={isOpen ? "m6 15 6-6 6 6" : "m6 9 6 6 6-6"} /></svg>
          </button>
          {isOpen && <div className="cfm-detail">
            <dl className="cfm-details-grid">
              <div><dt>Source section</dt><dd>{row.Section || "—"}</dd></div>
              <div><dt>Source page</dt><dd>Page {row.Page_No}</dd></div>
              <div><dt>Equipment tag</dt><dd>{row.Tag_No || "—"}</dd></div>
              <div><dt>Context</dt><dd>{row.Condition || "—"}</dd></div>
              <div><dt>CFIHOS code</dt><dd>Not assigned</dd></div>
              <div><dt>Mapping method</dt><dd>Not run</dd></div>
            </dl>
            <dl><dt>Property description</dt><dd className="cfm-muted">Available once the reference masterlist is connected.</dd></dl>
            <button type="button" className="cfm-locate" onClick={() => onLocate(row)}>Locate in PDF</button>
          </div>}
        </div>;
      })}
      {!visible.length && <div style={{padding:14}} className="cfm-muted">{active.length ? "No matching parameters." : "No active parameters."}</div>}
    </div>
    <div className="cfm-footer">Showing {visible.length} of {active.length} active parameters · Mapping not started</div>
  </div>;
}
