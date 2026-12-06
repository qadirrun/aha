"use client";
import {useMemo,useState} from 'react';
import {buildExport, type ExportRow, type Cell} from './excel-model';

type Props = {rows: readonly ExportRow[]; filename:string; dirty:boolean; onClose:()=>void};
type Format = 'wide'|'detailed'|'both';
export default function ExcelExport({rows,filename,dirty,onClose}:Props){
  const [section,setSection]=useState(true);
  const [unit,setUnit]=useState(true);
  const [verifiedOnly,setVerifiedOnly]=useState(false);
  const [format,setFormat]=useState<Format>('both');
  const [tab,setTab]=useState<'wide'|'detailed'>('wide');
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const model=useMemo(()=>buildExport(rows,filename,{section,unit,verifiedOnly}),[rows,filename,section,unit,verifiedOnly]);
  const blockers=model.issues.filter(i=>!i.wideOnly||format!=='detailed');
  const displayHeaders=tab==='wide'?model.wideHeaders:model.detailedHeaders;
  const displayRows=tab==='wide'?model.wideRows:model.detailedRows;
  const download=async()=>{
    if(busy||blockers.length)return;
    setBusy(true);setError('');
    try {
      // Browser-compatible ExcelJS build, loaded only when requested.
      const ExcelJS=await import('exceljs');
      const workbook=new ExcelJS.Workbook();
      const addSheet=(name:string,headers:string[],data:Cell[][])=>{
        const sheet=workbook.addWorksheet(name,{views:[{state:'frozen',ySplit:1,xSplit:2}]});
        sheet.addRow(headers);
        for(const row of data)sheet.addRow(row.map(v=>v===''?null:v));
        sheet.getRow(1).height=32;
        sheet.getRow(1).eachCell(cell=>{
          cell.font={bold:true,color:{argb:'FFFFFFFF'}};
          cell.fill={type:'pattern',pattern:'solid',fgColor:{argb:'FF217346'}};
          cell.alignment={vertical:'middle',wrapText:true};
        });
        for(let i=0;i<headers.length;i++){
          const max=data.slice(0,100).reduce((n,row)=>Math.max(n,String(row[i]??'').length),headers[i].length);
          sheet.getColumn(i+1).width=Math.min(48,Math.max(13,max+2));
        }
        sheet.autoFilter={from:{row:1,column:1},to:{row:1,column:headers.length}};
      };
      if(format!=='detailed')addSheet('Wide Format',model.wideHeaders,model.wideRows);
      if(format!=='wide')addSheet('Detailed Format',model.detailedHeaders,model.detailedRows);
      const buffer=await workbook.xlsx.writeBuffer();
      const bytes=new Uint8Array(buffer);
      const url=URL.createObjectURL(new Blob([bytes.buffer],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}));
      const a=document.createElement('a');a.href=url;
      a.download=(filename.replace(/\.pdf$/i,'').replace(/[<>:"/\\|?*\x00-\x1f]/g,'_')||'Datasheet')+'_verified.xlsx';
      document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);
    }catch(e){setError(e instanceof Error?e.message:String(e));}
    finally{setBusy(false);}
  };
  return <div className="pv-excel-overlay" onClick={e=>{if(e.target===e.currentTarget&&!busy)onClose();}}>
    <section className="pv-excel-dialog" role="dialog" aria-modal="true" aria-labelledby="pv-excel-title">
      <div className="pv-excel-head"><div><strong id="pv-excel-title">Excel export</strong><div className="pv-muted">{filename} · Current document</div></div><button className="pv-button" aria-label="Close Excel preview" disabled={busy} onClick={onClose}>×</button></div>
      <div className="pv-excel-options">
        <label><input type="checkbox" checked={section} disabled={busy} onChange={e=>setSection(e.target.checked)}/> Include section</label>
        <label><input type="checkbox" checked={unit} disabled={busy} onChange={e=>setUnit(e.target.checked)}/> Include unit</label>
        <label><input type="checkbox" checked={verifiedOnly} disabled={busy} onChange={e=>setVerifiedOnly(e.target.checked)}/> Verified only</label>
        <label>Format <select className="pv-select" value={format} disabled={busy} onChange={e=>{const f=e.target.value as Format;setFormat(f);if(f!=='both')setTab(f);}}><option value="both">Both formats</option><option value="wide">Wide format</option><option value="detailed">Detailed format</option></select></label>
      </div>
      {dirty&&<div className="pv-excel-note">Unsaved changes: this export includes the current on-screen corrections. Exporting does not save them to the application.</div>}
      {model.pendingCount>0&&<div className="pv-excel-note">{model.pendingCount} pending record(s) included. Select Verified only to exclude them.</div>}
      <div className="pv-excel-stats"><span>{model.recordCount} source records</span><span>{model.populatedCount} populated values</span><span>{model.wideHeaders.length-2} parameter columns</span><span>{model.wideRows.length} document/tag rows</span></div>
      {model.wideRows.length>1&&model.untaggedCount>0&&<div className="pv-excel-note">Records without an equipment tag appear in their own row. They are not copied to other tags.</div>}
      {blockers.length>0&&<div className="pv-excel-errors" role="alert"><strong>{blockers.length} export issue(s)</strong><div>Correct the records or change export settings. No wide-format values will be silently overwritten.</div><ul>{blockers.map((i,j)=><li key={j}>{i.message}</li>)}</ul></div>}
      {format==='detailed'&&model.issues.some(i=>i.wideOnly)&&<div className="pv-excel-note">Wide-format conflicts exist. Detailed-only export preserves separate records and does not pivot them.</div>}
      <div className="pv-excel-tabs">{(format==='both'||format==='wide')&&<button className={`pv-button ${tab==='wide'?'pv-validate-button':''}`} onClick={()=>setTab('wide')}>Wide format</button>}{(format==='both'||format==='detailed')&&<button className={`pv-button ${tab==='detailed'?'pv-validate-button':''}`} onClick={()=>setTab('detailed')}>Detailed format</button>}</div>
      {tab==='wide'&&model.issues.some(i=>i.wideOnly)&&<div className="pv-excel-note">Wide preview is incomplete where headers collide; export is blocked until resolved.</div>}
      <div className="pv-excel-grid"><table><thead><tr>{displayHeaders.slice(0,200).map((h,i)=><th key={i}>{h}</th>)}</tr></thead><tbody>{displayRows.slice(0,30).map((r,i)=><tr key={i}>{r.slice(0,200).map((v,j)=><td key={j}>{v??''}</td>)}</tr>)}</tbody></table></div>
      <div className="pv-muted">Preview: {Math.min(displayRows.length,30)} of {displayRows.length} rows · {Math.min(displayHeaders.length,200)} of {displayHeaders.length} columns. Export includes all matching records. Values are kept as text to preserve original precision and identifiers.</div>
      {error&&<div role="alert" className="pv-excel-errors">Export failed: {error}</div>}
      <div className="pv-excel-foot"><button className="pv-button" disabled={busy} onClick={onClose}>Close</button><button className="pv-button pv-validate-button" disabled={busy||!!blockers.length} onClick={()=>void download()}>{busy?'Generating…':'Download Excel (.xlsx)'}</button></div>
    </section>
    <style>{`.pv-excel-overlay{position:fixed;inset:0;z-index:1000;background:#0f172a66;display:flex;align-items:center;justify-content:center;padding:18px}.pv-excel-dialog{background:white;border:1px solid #dbe2ea;border-radius:12px;box-shadow:0 20px 60px #0003;width:min(1200px,96vw);max-height:92vh;overflow:auto;padding:18px;display:grid;gap:12px;font-size:13px}.pv-excel-head,.pv-excel-foot{display:flex;justify-content:space-between;align-items:center;gap:10px}.pv-excel-head strong{font-size:18px}.pv-excel-foot{justify-content:flex-end}.pv-excel-options{display:flex;flex-wrap:wrap;align-items:center;gap:14px}.pv-excel-options label{display:flex;align-items:center;gap:5px}.pv-excel-options select{width:auto;padding:5px}.pv-excel-stats{display:flex;gap:12px;flex-wrap:wrap;color:#475569;font-size:12px}.pv-excel-note{font-size:12px;color:#92400e}.pv-excel-errors{color:#991b1b;background:#fef2f2;border:1px solid #fecaca;padding:8px;border-radius:6px;font-size:12px}.pv-excel-errors ul{max-height:100px;overflow:auto;margin:5px 0;padding-left:20px}.pv-excel-tabs{display:flex;gap:6px}.pv-excel-grid{overflow:auto;max-height:42vh;border:1px solid #dbe2ea;border-radius:6px}.pv-excel-grid table{border-collapse:separate;border-spacing:0;min-width:100%;font-size:12px}.pv-excel-grid th{background:#217346;color:#fff;position:sticky;top:0;text-align:left;min-width:120px;padding:9px;vertical-align:top;border-right:1px solid #ffffff33}.pv-excel-grid td{padding:8px;border-bottom:1px solid #e2e8f0;border-right:1px solid #e2e8f0;white-space:pre-wrap;overflow-wrap:anywhere;max-width:360px}`}</style>
  </div>;
}
