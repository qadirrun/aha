"use client";

import { Fragment, useCallback, useEffect, useRef, useState } from "react";
import SortHandle from "./SortHandle";
import { reorderParameters } from "./reorderParameters";
import PdfCanvas from "./PdfCanvas";
import { usePdfGestures } from "./usePdfGestures";
import ExcelExport from "./ExcelExport";
import CfihosMapping from "./CfihosMapping";

type BBox = [number, number, number, number] | null;
type Parameter = {
  id: string;
  Table_ID?: string;
  Table_Title?: string;
  Table_Headers?: string[];
  Table_Values?: string[];
  Table_Shared?: boolean;
  Is_Deleted?: boolean;
  Is_Manual?: boolean;
  File_Name: string;
  Page_No: number;
  Tag_No: string;
  Section: string;
  Parameter: string;
  Condition: string;
  Value: string;
  Unit: string;
  Raw_Value: string;
  Parameter_BBox: BBox;
  Value_BBox: BBox;
  Source_Row: number;
  Verification_Status: string;
  Review_Flag: string;
};
type DocumentStatus =
  | "Not started"
  | "In progress"
  | "Ready to validate"
  | "All verified"
  | "Unavailable";

type Payload = {
  files: string[];
  rows: Parameter[];
  status?: DocumentStatus;
};

type SaveResponse = {
  ok: boolean;
  status?: DocumentStatus;
  rows?: Parameter[];
};
const css = `
  .pv-sort-handle{border:0;background:transparent;color:#737373;cursor:grab;touch-action:none;user-select:none;min-width:24px;min-height:34px;padding:3px;font-size:20px;line-height:1;flex:none}
  .pv-sort-handle:disabled{opacity:.3;cursor:not-allowed}.pv-sort-handle:active{cursor:grabbing}.pv-sort-handle:focus-visible{outline:2px solid #2563eb}
  .pv-sort-source>td{opacity:.55}.pv-sort-before>td{box-shadow:inset 0 2px #2563eb}.pv-sort-after>td{box-shadow:inset 0 -2px #2563eb}
  .pv-sort-cell{display:flex;align-items:center;gap:2px}.pv-sort-cell>textarea{min-width:0;flex:1}

  .pv-review-tabs{display:flex;gap:20px;padding:0 14px;border-bottom:1px solid #e5e7eb;flex-wrap:wrap}
  .pv-review-tabs button{background:none;border:0;border-bottom:2px solid transparent;padding:13px 2px 11px;font:inherit;font-size:13px;color:#737373;cursor:pointer}
  .pv-review-tabs button[aria-pressed=true]{border-bottom-color:#171717;color:#171717;font-weight:650}
  .pv-review-tabs button:focus-visible{outline:2px solid #737373;outline-offset:-2px}

  .pv-root{font-family:system-ui,-apple-system,Segoe UI,sans-serif;color:#17253b;background:#f4f7fb;min-height:100vh;padding:24px}
  .pv-header{display:flex;justify-content:space-between;gap:16px;align-items:center;margin-bottom:18px;flex-wrap:wrap}
  .pv-title{font-size:24px;font-weight:750;margin:0}.pv-sub{color:#64748b;font-size:13px;margin:5px 0}
  .pv-main{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:16px;align-items:start}
  .pv-card{background:white;border:1px solid #e1e7ef;border-radius:12px;overflow:hidden;box-shadow:0 3px 14px #1e293b0a}
  .pv-bar{padding:13px 16px;border-bottom:1px solid #e1e7ef;display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap}
  .pv-label{font-weight:650;font-size:14px}.pv-muted{color:#64748b;font-size:12px}
  .pv-button{border:1px solid #d9e1eb;border-radius:7px;background:#fff;color:#243247;padding:8px 12px;cursor:pointer;font:inherit;font-size:13px}
  .pv-button:disabled{opacity:.5;cursor:not-allowed}.pv-primary{background:#1763c6;color:#fff;border-color:#1763c6}
  .pv-green{background:#16803c;color:white;border-color:#16803c}.pv-input,.pv-select{box-sizing:border-box;width:100%;border:1px solid #cbd5e1;border-radius:7px;padding:9px 10px;background:white;font:inherit;font-size:13px;color:#17253b}
  .pv-preview-scroll{background:#e8edf4;overflow:auto;max-height:75vh;padding:18px;display:flex;justify-content:safe center;align-items:flex-start}
  .pv-preview-scroll[data-pan="true"]{touch-action:none;cursor:grab;user-select:none;overscroll-behavior:contain}
  .pv-preview-scroll[data-pan="true"]:active{cursor:grabbing}
  .pv-preview-scroll[data-pan="true"] .textLayer{pointer-events:none;user-select:none}
  .pv-preview-scroll[data-highlight="none"] .pv-box{visibility:hidden}
  .pv-preview-scroll[data-highlight="corners"] .pv-box{border:0;background:linear-gradient(currentColor,currentColor) top left/7px 1px,linear-gradient(currentColor,currentColor) top left/1px 7px,linear-gradient(currentColor,currentColor) top right/7px 1px,linear-gradient(currentColor,currentColor) top right/1px 7px,linear-gradient(currentColor,currentColor) bottom left/7px 1px,linear-gradient(currentColor,currentColor) bottom left/1px 7px,linear-gradient(currentColor,currentColor) bottom right/7px 1px,linear-gradient(currentColor,currentColor) bottom right/1px 7px;background-repeat:no-repeat}
  .pv-param-box{color:#2563eb}.pv-value-box{color:#169b51}
  .pv-pdf{position:relative;box-shadow:0 3px 14px #0002;background:white;flex:none;align-self:flex-start;width:max-content;height:max-content;line-height:0}
  .pv-box{position:absolute;box-sizing:border-box;border:1px solid;pointer-events:none;z-index:3;background:transparent}
  .pv-param-box{border-color:#2563eb;background:transparent}.pv-value-box{border-color:#169b51;background:transparent}
  .pv-preview-scroll[data-highlight="yellow"] .pv-param-box{border:1px solid #eab308;background:rgba(250,204,21,.32);border-radius:2px;mix-blend-mode:multiply}
  .pv-preview-scroll[data-highlight="yellow"] .pv-value-box{border:1px solid #f59e0b;background:rgba(250,204,21,.42);border-radius:2px;mix-blend-mode:multiply}
  .pv-list{padding:12px;max-height:54vh;overflow:auto}.pv-item{width:100%;text-align:left;display:grid;grid-template-columns:1fr auto;gap:8px;border:1px solid #e6eaf0;background:white;border-radius:8px;padding:11px;margin-bottom:7px;cursor:pointer}
  .pv-row{display:flex;align-items:center;gap:5px;margin-bottom:5px}
  .pv-row .pv-item{flex:1;min-width:0;margin:0;padding:7px 9px}
  .pv-icon-button{display:inline-flex;align-items:center;justify-content:center;flex:0 0 28px;width:28px;height:28px;padding:0;border:1px solid #e1e7ef;border-radius:5px;background:#fff;cursor:pointer}
  .pv-icon-button svg{width:15px;height:15px;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}
  .pv-icon-add{color:#15803d}.pv-icon-add:hover{background:#dcfce7;border-color:#86efac}
  .pv-icon-delete{color:#b91c1c}.pv-icon-delete:hover{background:#fee2e2;border-color:#fca5a5}
  .pv-icon-button:disabled{opacity:.4;cursor:not-allowed}.pv-icon-button:focus-visible{outline:2px solid #2563eb;outline-offset:2px}
  .pv-item.active{background:#eff6ff;border-color:#438cf3}.pv-item-name{font-size:13px;font-weight:600;overflow-wrap:anywhere}.pv-item-value{font-size:12px;color:#475569;margin-top:4px;overflow-wrap:anywhere}
  .pv-pill{font-size:11px;color:#7c5c00;background:#fff4c7;border-radius:99px;padding:3px 8px;align-self:start}
  .pv-pill.done{color:#166534;background:#dcfce7}.pv-editor{padding:16px;border-top:1px solid #e5eaf0;display:grid;gap:9px}
  .pv-field-label{display:block;font-size:12px;color:#64748b;margin:0 0 4px}.pv-actions{display:flex;justify-content:flex-end;gap:8px;padding:12px 16px;border-top:1px solid #e5eaf0}
  .pv-count{font-size:12px;color:#64748b}.pv-legend{padding:9px 14px;font-size:12px;display:flex;gap:18px;justify-content:center}
  .pv-dot{display:inline-block;width:10px;height:10px;margin-right:5px;border-radius:2px}.pv-status{padding:8px 16px;color:#0f766e;font-size:12px}
  .pv-table-scroll{overflow:auto;max-height:65vh;padding:0 10px 10px}
  .pv-table{width:100%;border-collapse:separate;border-spacing:0;table-layout:fixed;font-size:12px;min-width:460px}
  .pv-table th{position:sticky;top:0;z-index:2;background:#f1f5f9;text-align:left;padding:8px 5px;color:#475569;border-bottom:1px solid #cbd5e1;font-size:11px}
  .pv-table td{padding:4px 3px;border-bottom:1px solid #e2e8f0;vertical-align:middle}
  .pv-table tr.active td{background:#eff6ff}.pv-table tr:hover td{background:#f8fafc}.pv-table tr.active:hover td{background:#eff6ff}
  .pv-cell{width:100%;min-width:0;box-sizing:border-box;border:1px solid transparent;border-radius:4px;background:transparent;color:#17253b;padding:6px 4px;font:inherit;resize:none;display:block}
  .pv-cell:hover{border-color:#cbd5e1}.pv-cell:focus{outline:none;border-color:#2563eb;background:white;box-shadow:0 0 0 1px #2563eb}
  .pv-cell-name{font-weight:600}.pv-cell-actions{display:flex;gap:3px;align-items:center;justify-content:flex-end}
  .pv-cell-actions .pv-icon-button{width:25px;height:25px;flex-basis:25px}.pv-icon-verify{color:#64748b}.pv-icon-verify.done{color:#15803d;background:#dcfce7}
  .pv-cell-status{font-size:11px;color:#475569}.pv-cell-status.done{color:#15803d}
  .pv-root{padding:16px;background:#f5f7fa}
  .pv-header{margin-bottom:14px}.pv-title{font-size:22px}.pv-sub{display:none}
  .pv-heading{display:flex;align-items:center;gap:14px;flex-wrap:wrap;min-width:0}
  .pv-back{display:inline-flex;align-items:center;gap:7px;white-space:nowrap;flex-shrink:0;background:#171717;color:#fff;border-color:#171717}
  .pv-back:hover:not(:disabled){background:#333;border-color:#333}
  .pv-document-heading{min-width:0;max-width:650px;flex:1 1 260px;text-align:right;font-size:13px;overflow-wrap:anywhere}
  @media(max-width:930px){.pv-document-heading{text-align:left}}
  .pv-card{border-radius:10px;box-shadow:0 1px 3px #0f172a08}
  .pv-main{gap:14px;align-items:stretch}
  .pv-card{display:flex;flex-direction:column;min-width:0}
  .pv-bar{padding:12px 14px;min-height:44px;flex-shrink:0}
  .pv-toolbar{padding:10px 12px;display:flex;gap:8px;align-items:center;flex-wrap:wrap;border-bottom:1px solid #e2e8f0}
  .pv-toolbar .pv-input{flex:1 1 190px;width:auto;min-width:0;padding:8px 10px}
  .pv-toolbar .pv-button{padding:7px 9px;font-size:12px;white-space:nowrap}
  .pv-selection{display:flex;gap:5px;align-items:center;flex-wrap:wrap}
  .pv-table-scroll{flex:1;max-height:65vh;padding:0 10px 8px;min-height:120px}
  .pv-preview-scroll{flex:1;min-height:240px;padding:14px}
  .pv-table th{background:#f4f6f9;padding:9px 5px}
  .pv-table td{padding:3px 3px;border-bottom-color:#edf0f4}
  .pv-cell{padding:5px 4px}.pv-cell-actions{gap:2px}
  .pv-cell-actions .pv-icon-button{border-color:transparent;background:transparent}
  .pv-cell-actions .pv-icon-button:hover{border-color:#d9e1eb;background:#f1f5f9}
  .pv-cell-actions .pv-icon-verify.done{background:#eaf7ee;color:#15803d}
  .pv-validation{padding:5px 12px;background:#f8fafc;border-bottom:1px solid #e2e8f0;font-size:11px;flex-shrink:0}
  .pv-validation-controls{display:flex;align-items:center;justify-content:flex-end;gap:8px;flex-wrap:wrap;margin-left:auto}
  .pv-validation-controls .pv-button{white-space:nowrap}
  .pv-check-button {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 6px;
    min-height: 34px;
    padding: 8px 14px;
    border: 1px solid #e5e5e5;
    border-radius: 999px;
    background: #ffffff;
    color: #171717;
    font-size: 13px;
    font-weight: 500;
  }

  .pv-check-button:hover:not(:disabled) {
    background: #f5f5f5;
    border-color: #d4d4d4;
  }

  .pv-validate-button {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 6px;
  }

  .pv-check-button svg,
  .pv-validate-button svg {
    width: 16px;
    height: 16px;
    fill: none;
    stroke: currentColor;
    stroke-width: 1.8;
    stroke-linecap: round;
    stroke-linejoin: round;
  }
  .pv-validate-button {
    background: #171717;
    color: #ffffff;
    border: 1px solid #171717;
    border-radius: 999px;
    padding: 8px 18px;
    min-height: 34px;
    font-size: 13px;
    font-weight: 500;
    transition: background 0.15s ease;
  }

  .pv-validate-button:hover:not(:disabled) {
    background: #333333;
    border-color: #333333;
  }

  .pv-validate-button:focus-visible {
    outline: 2px solid #737373;
    outline-offset: 2px;
  }  
  .pv-save-button {
    width: 46px;
    height: 34px;
    flex: 0 0 46px;
    border-radius: 999px;
    background: #ffffff;
    color: #171717;
    border: 1px solid #e5e5e5;
    transition: background 0.15s ease;
  }

  .pv-save-button:hover:not(:disabled) {
    background: #f5f5f5;
    border-color: #d4d4d4;
  }

  .pv-save-button:disabled {
    background: #fafafa;
    color: #a3a3a3;
    border-color: #e5e5e5;
    opacity: 1;
    cursor: not-allowed;
  }

  .pv-save-button svg {
    width: 17px;
    height: 17px;
  }  
  .pv-validation-result{font:inherit;font-size:11px;font-weight:600;white-space:nowrap;border:0;background:transparent;padding:4px 0}
  .pv-validation-result.clickable{cursor:pointer;text-decoration:underline;text-underline-offset:3px}
  .pv-validation-result:focus-visible{outline:2px solid #2563eb;outline-offset:2px}
  .pv-validation-summary{display:flex;align-items:center;gap:8px;flex-wrap:wrap;min-height:24px}
  .pv-validation-summary button{margin-left:auto;border:0;background:transparent;color:#2563eb;cursor:pointer;font:inherit;padding:3px 4px}
  .pv-validation-summary button:focus-visible{outline:2px solid #2563eb;outline-offset:2px}
  .pv-validation-head{display:flex;gap:12px;align-items:center;flex-wrap:wrap}
  .pv-validation-head strong{margin-right:auto;color:#334155}
  .pv-footer{padding:9px 12px;border-top:1px solid #e2e8f0;display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;font-size:11px;color:#64748b}
  .pv-removed{padding:8px 12px;border-top:1px solid #edf0f4;font-size:12px}.pv-removed summary{cursor:pointer;color:#475569}
  .pv-insert-first{margin:6px 0 0;border:0;background:transparent;color:#475569;padding:4px 6px;font-size:11px}
  @media(max-width:930px){.pv-main{grid-template-columns:1fr}.pv-preview-scroll{max-height:65vh}}
  .pv-document-status {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    margin-top: 5px;
    font-size: 11px;
    font-weight: 500;
    color: #737373;
  }
  .pv-status-dot {
    width: 6px;
    height: 6px;
    border-radius: 50%;
    background: currentColor;
  }
  .pv-document-status[data-status="In progress"] { color: #b45309; }
  .pv-document-status[data-status="Ready to validate"] { color: #2563eb; }
  .pv-document-status[data-status="All verified"] { color: #15803d; }
  .pv-document-status[data-status="Unavailable"] { color: #dc2626; }
`;

function validBounds(bbox: BBox): bbox is NonNullable<BBox> {
  return !!bbox && bbox.length === 4 && bbox.every(Number.isFinite) && bbox[2] > bbox[0] && bbox[3] > bbox[1];
}

function Bounds({ bbox, size, kind }: { bbox: BBox; size: [number, number] | null; kind: "param" | "value" }) {
  if (!validBounds(bbox) || !size || !size[0] || !size[1]) return null;
  const [x0,y0,x1,y1] = bbox;
  return <div className={`pv-box ${kind === "param" ? "pv-param-box" : "pv-value-box"}`} style={{
    left: `${x0 / size[0] * 100}%`, top: `${y0 / size[1] * 100}%`,
    width: `${(x1 - x0) / size[0] * 100}%`, height: `${(y1 - y0) / size[1] * 100}%`,
  }} />;
}

type EditableField = "Parameter" | "Value" | "Unit" | "Section" | "Condition";

function EditableCell({ row, field, disabled, onSelect, onChange, onCancel }: {
  row: Parameter; field: EditableField; disabled: boolean;
  onSelect: () => void; onChange: (value: string) => void;
  onCancel: (value: string, status: string) => void;
}) {
  const start = useRef({ value: "", status: "Pending" });
  const ref = useRef<HTMLTextAreaElement>(null);
  useEffect(()=>{
    const el=ref.current; if(!el)return;
    const fit=()=>{el.style.height="auto";el.style.height=`${Math.max(28,el.scrollHeight+2)}px`;};
    fit();
    let width=el.clientWidth;
    const observer=new ResizeObserver(()=>{if(el.clientWidth!==width){width=el.clientWidth;fit();}});
    observer.observe(el);return ()=>observer.disconnect();
  },[row[field]]);
  return <textarea ref={ref}
    rows={1}
    className={`pv-cell ${field === "Parameter" ? "pv-cell-name" : ""}`}
    aria-label={`${field} for ${row.Parameter || "new parameter"}`}
    title={row[field] || field}
    value={row[field] || ""}
    placeholder="—"
    disabled={disabled}
    onFocus={e => {
      start.current = { value: row[field] || "", status: row.Verification_Status };
      onSelect();
      e.currentTarget.select();
    }}
    onChange={e => onChange(e.target.value)}
    onKeyDown={e => {
      if (e.key === "Escape") {
        e.preventDefault(); onCancel(start.current.value, start.current.status); e.currentTarget.blur();
      } else if (e.key === "Enter" && !e.shiftKey) {
        e.preventDefault(); e.currentTarget.blur();
      }
    }}
    onInput={e => { const el = e.currentTarget; el.style.height = "auto"; el.style.height = `${Math.max(28, el.scrollHeight + 2)}px`; }}
  />;
}

type ValidationIssue = { code: string; level: "error" | "warning"; message: string; ids: string[] };
// Conservative normalization: punctuation at the end, case and whitespace only.
function normalizeHeader(value: string | undefined) {
  return (value || "").normalize("NFKC").trim().toLowerCase().replace(/\s+/g, " ").replace(/[.]+$/, "").trim();
}
function validateRecords(rows: Parameter[]): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  const keys = new Map<string, { ids: string[]; label: string; count: number }>();
  const add = (code: string, level: ValidationIssue["level"], message: string, ids: string[]) => issues.push({code,level,message,ids});
  for (const r of rows) {
    if (r.Is_Deleted) continue;
    const name = (r.Parameter || "").trim();
    if (!normalizeHeader(name)) add("name", "error", "Missing parameter name", [r.id]);
    const headers = r.Table_Headers || [];
    const values = r.Table_Values || [];
    if (r.Table_ID) {
      const normalized = headers.map(normalizeHeader);
      if (!headers.length || normalized.some(h=>!h) || new Set(normalized).size !== headers.length)
        add("headers", "error", `${name || "Unnamed row"}: empty or duplicate table headers`, [r.id]);
      if (values.length !== headers.length || (r.Table_Shared && values.slice(1).some(v=>v.trim())))
        add("structure", "error", `${name || "Unnamed row"}: inconsistent table value structure`, [r.id]);
    }
    const entries = r.Table_ID ? (r.Table_Shared ? [{context:"",value:values[0]||""}] : headers.map((context,i)=>({context,value:values[i]||""}))) : [{context:r.Condition||"",value:r.Value||""}];
    if (!entries.some(e=>e.value.trim() && !/^[:\s]+$/.test(e.value)))
      add("empty", "warning", `${name || "Unnamed row"}: no populated value`, [r.id]);
    for (const e of entries) {
      if (!normalizeHeader(name)) continue;
      // Compare the actual rendered header, scoped by document and equipment tag.
      // Keep empty cells in collision detection; they may still define export columns.
      const label = [r.Section,name,e.context].map(x=>(x||"").trim()).filter(Boolean).join(" - ");
      const header = [r.Section,name,e.context].map(normalizeHeader).filter(Boolean).join(" - ");
      const key = JSON.stringify([r.File_Name,normalizeHeader(r.Tag_No),header]);
      const group = keys.get(key) || {ids:[],label,count:0};
      if (!group.ids.includes(r.id)) group.ids.push(r.id);
      group.count++; keys.set(key,group);
    }
  }
  for (const group of keys.values()) if (group.count>1)
    add("duplicate", "error", `Potential Excel header collision: ${group.label} (${group.count} values)`,group.ids);
  return issues;
}

export default function ParameterVerificationPage() {
  const [excelOpen,setExcelOpen] = useState(false);
  const [validationOpen,setValidationOpen] = useState(false);
  const [validationDetails,setValidationDetails] = useState(false);
  const [filename,setFilename] = useState("");
  const [activeTab,setActiveTab] = useState<"parameters"|"cfihos">("parameters");
  const [documentStatus, setDocumentStatus] =
    useState<DocumentStatus>("Not started");
  const [rows,setRows] = useState<Parameter[]>([]);
  const [sortUndo,setSortUndo] = useState<{before:Parameter[];after:Parameter[]}|null>(null);
  const [selected,setSelected] = useState<string | null>(null);
  const [page,setPage] = useState(1);
  const [pages,setPages] = useState(1);
  const [pdfSize,setPdfSize] = useState<[number,number] | null>(null);
  const [pdfWidth,setPdfWidth] = useState(750);
  const [zoom,setZoom] = useState(1);
  const [panMode,setPanMode] = useState(true);
  const [highlight,setHighlight] = useState("yellow");
  const [filter,setFilter] = useState("");
  const [message,setMessage] = useState("");
  // `saving` locks editing during document changes.
  const [saving, setSaving] = useState(false);
  const [saveState,setSaveState] = useState<"idle"|"saving"|"saved"|"error">("idle");
  const [saveError,setSaveError] = useState("");
  const savedRows = useRef<Parameter[] | null>(null);
  const inFlight = useRef(false);
  const [checked,setChecked] = useState<string[]>([]);
  const [config,setConfig] = useState(false);
  const [headers,setHeaders] = useState(["", ""]);
  const [firstHeader,setFirstHeader] = useState(false);
  const [manage,setManage] = useState<{id:string; title:string; columns:{index:number;name:string}[]} | null>(null);
  const [sectionOpen,setSectionOpen] = useState(false);
  const [sectionName,setSectionName] = useState("");
  const [collapsed,setCollapsed] = useState<string[]>([]);
  const focusNew = useRef<string | null>(null);
  const measureRef = useRef<HTMLDivElement>(null);
  usePdfGestures(measureRef,zoom,setZoom,panMode);
  const pendingLocate = useRef<{id:string; page:number} | null>(null);
  const [locateRequest,setLocateRequest] = useState(0);
  useEffect(() => {
    const element = measureRef.current;
    if (!element) return;
    const observer = new ResizeObserver(entries => setPdfWidth(Math.max(100,Math.floor(entries[0].contentRect.width))));
    observer.observe(element); return () => observer.disconnect();
  },[]);
  const load = useCallback(async (file?:string) => {
    const q = file ? `?file=${encodeURIComponent(file)}` : "";
    const res = await fetch(`/api/parameters${q}`,{cache:"no-store"});
    if (!res.ok) throw new Error(await res.text());
    const body:Payload = await res.json();
    setDocumentStatus(body.status ?? "Not started");
    const current = file || body.files[0] || "";
    pendingLocate.current=null;
    setSortUndo(null); setActiveTab("parameters"); setFilename(current); setPdfSize(null); setPages(1); setFilter("");
    savedRows.current=body.rows;  setSaveState("saved"); setSaveError("");
    setExcelOpen(false); setValidationOpen(false); setValidationDetails(false); setRows(body.rows); setChecked([]); setConfig(false); setManage(null); setSectionOpen(false); setSectionName(""); setCollapsed([]);
    setSelected(body.rows.find(r=>!r.Is_Deleted)?.id || null);
    setPage(body.rows.find(r=>!r.Is_Deleted)?.Page_No || 1);
    setMessage("");
  },[]);
  useEffect(() => { load(new URLSearchParams(window.location.search).get("file") || undefined).catch(e=>setMessage(String(e))); },[load]);
  const live = rows.filter(r=>!r.Is_Deleted);
  const issues = validationOpen ? validateRecords(live) : [];
  const issueIds = new Set(issues.flatMap(i=>i.ids));
  const errors = issues.filter(i=>i.level==="error").length;
  const selectedRows = live.filter(r=>checked.includes(r.id));
  const contiguous = selectedRows.length>0 && selectedRows.every((r,i)=>!r.Table_ID && (r.Section||"") === (selectedRows[0].Section||"") && r.Page_No===selectedRows[0].Page_No && live[live.indexOf(selectedRows[0])+i]?.id===r.id);
  const convert = () => {
    const names=headers.map(h=>h.trim());
    if(!contiguous || names.some(h=>!h) || new Set(names.map(h=>h.toLowerCase())).size!==names.length || selectedRows.length< (firstHeader?2:1)){setMessage("Select consecutive rows on one page and enter unique column names.");return;}
    const id=crypto.randomUUID();
    setRows(old=>old.map(r=>!checked.includes(r.id)?r:firstHeader&&r.id===selectedRows[0].id?{...r,Is_Deleted:true}:{...r,Table_ID:id,Table_Headers:names,Table_Values:[r.Value,...names.slice(1).map(()=>"")],Table_Shared:false,Verification_Status:"Pending"}));
    setChecked([]);setConfig(false);setMessage("Table created. Correct units and values from the PDF; existing extracted values are in the first column.");
  };
  const changeTable = (id:string, patch:Partial<Parameter>)=>setRows(old=>old.map(r=>r.id===id?{...r,...patch,Verification_Status:"Pending"}:r));
  const applyColumns = () => {
    if(!manage)return;
    const names=manage.columns.map(c=>c.name.trim());
    if(names.length<2 || names.some(n=>!n) || new Set(names.map(n=>n.toLowerCase())).size!==names.length){setMessage("Enter at least two unique column names.");return;}
    const members=rows.filter(r=>r.Table_ID===manage.id);
    const dropped=(members[0]?.Table_Headers||[]).map((_,i)=>i).filter(i=>!manage.columns.some(c=>c.index===i));
    if(members.some(r=>!r.Table_Shared && dropped.some(i=>r.Table_Values?.[i]?.trim())) && !window.confirm("Removed columns contain values, including possibly removed rows. Discard those values?"))return;
    setRows(old=>old.map(r=>r.Table_ID!==manage.id?r:{...r,Table_Title:manage.title.trim()||"Multi-value table",Table_Headers:names,Table_Values:r.Table_Shared?[r.Table_Values?.[0]||"",...names.slice(1).map(()=>"")]:manage.columns.map(c=>c.index<0?"":r.Table_Values?.[c.index]||""),Verification_Status:"Pending"}));
    setManage(null);setMessage("Columns updated. Click Save to persist changes.");
  };
  const canMove = (id:string) => {
    const members=live.filter(r=>r.Table_ID===id);
    if(!members.length||!selectedRows.length||filter||selectedRows.some(r=>r.Table_ID||r.Page_No!==members[0].Page_No||(r.Section||"")!==(members[0].Section||"")))return false;
    const ids=new Set([...members,...selectedRows].map(r=>r.id));
    const positions=live.map((r,i)=>ids.has(r.id)?i:-1).filter(i=>i>=0);
    return positions[positions.length-1]-positions[0]+1===positions.length;
  };
  const moveInto = (target:Parameter) => {
    if(!target.Table_ID||!canMove(target.Table_ID))return;
    const names=target.Table_Headers||[];
    setRows(old=>old.map(r=>checked.includes(r.id)&&!r.Is_Deleted?{...r,Table_ID:target.Table_ID,Table_Title:target.Table_Title,Table_Headers:[...names],Table_Values:[r.Value,...names.slice(1).map(()=>"")],Table_Shared:false,Verification_Status:"Pending"}:r));
    setChecked([]);setConfig(false);setMessage("Rows moved into table. Correct values and units from the PDF.");
  };
  const flattenRow = (r:Parameter):Parameter[] => {
    const names=r.Table_Headers||[];
    const entries=r.Table_Shared?[{condition:"",value:r.Table_Values?.[0]||""}]:names.map((condition,i)=>({condition,value:r.Table_Values?.[i]||""}));
    return entries.map((entry,i)=>({...r,id:i===0?r.id:crypto.randomUUID(),Is_Manual:i===0?r.Is_Manual:true,Source_Row:i===0?r.Source_Row:0,Parameter_BBox:i===0?r.Parameter_BBox:null,Value_BBox:null,Table_ID:undefined,Table_Title:undefined,Table_Headers:undefined,Table_Values:undefined,Table_Shared:undefined,Condition:entry.condition,Value:entry.value,Verification_Status:"Pending"}));
  };
  const ungroup = (id:string) => {
    if(!window.confirm("Ungroup this table into ordinary rows? Each separate column becomes a parameter record with its condition. Shared values remain one record."))return;
    setRows(old=>old.flatMap(r=>r.Table_ID===id?flattenRow(r):[r]));setManage(null);setMessage("Table ungrouped. Context column shows the original column names.");
  };
  const moveOut = (r:Parameter) => {
    if(!window.confirm("Move this parameter out as ordinary records, preserving its column values?"))return;
    setRows(old=>{const next=old.filter(x=>x.id!==r.id);const last=next.reduce((i,x,j)=>x.Table_ID===r.Table_ID?j:i,-1);const pos=last<0?old.indexOf(r):last+1;next.splice(pos,0,...flattenRow(r));return next;});setMessage("Parameter moved out. Context column shows the original column names.");
  };
  const sectionSelection = new Set(selectedRows.map(r=>r.id));
  // A table is assigned as a whole, never split by a section operation.
  for(const r of selectedRows) if(r.Table_ID) for(const x of rows) if(x.Table_ID===r.Table_ID) sectionSelection.add(x.id);
  const assignSection = () => {
    if(!sectionSelection.size)return;
    const name=sectionName.trim();
    setRows(old=>old.map(r=>sectionSelection.has(r.id)&&r.Section!==name?{...r,Section:name,Verification_Status:"Pending"}:r));
    setChecked([]);setSectionOpen(false);setCollapsed([]);setMessage(name?`Assigned to section: ${name}. Click Save to persist changes.`:"Section removed from selected records. Click Save to persist changes.");
  };
  const deleteSectionOnly = (name:string, members:Parameter[]) => {
    if(!name || saving || filter)return;
    if(!window.confirm(`Remove section "${name}" from these ${members.length} records? All parameters, values and tables will be kept.`))return;
    const ids=new Set(members.map(r=>r.id));
    const tableIds=new Set(members.flatMap(r=>r.Table_ID?[r.Table_ID]:[]));
    setRows(old=>old.map(r=>(ids.has(r.id)||(r.Table_ID&&tableIds.has(r.Table_ID)))&&r.Section?{...r,Section:"",Verification_Status:"Pending"}:r));
    setChecked([]);setCollapsed([]);setSectionOpen(false);setConfig(false);
    setMessage("Section removed. All parameters and table structures kept. Click Save to persist changes.");
  };
  const active = live.find(r=>r.id===selected);
  const insert = (after?: Parameter) => {
    const newRow: Parameter = {
      id: crypto.randomUUID(), File_Name: filename, Page_No: after?.Page_No ?? page,
      Tag_No: after?.Tag_No ?? "", Section: after?.Section ?? "", Parameter: "", Condition: "", Value: "", Unit: "", Raw_Value: "",
      Parameter_BBox: null, Value_BBox: null, Source_Row: 0,
      Verification_Status: "Pending", Review_Flag: "Manual entry", Is_Manual: true, Is_Deleted: false
    };
    if(after?.Table_ID){newRow.Table_ID=after.Table_ID;newRow.Table_Title=after.Table_Title;newRow.Table_Headers=[...(after.Table_Headers||[])];newRow.Table_Values=(after.Table_Headers||[]).map(()=>"");newRow.Table_Shared=false;}
    setRows(prev=>{const next=[...prev]; const i=after?next.findIndex(r=>r.id===after.id)+1:next.length;next.splice(i,0,newRow);return next;});
    focusNew.current = newRow.id; setFilter(""); selectRow(newRow);
  };
  const remove = (r:Parameter) => {
    setRows(prev=>prev.map(x=>x.id===r.id?{...x,Is_Deleted:true}:x));setChecked(old=>old.filter(id=>id!==r.id));
    if(selected===r.id)setSelected(null);
  };
  const update = (id:string,field:EditableField,value:string) => setRows(prev=>prev.map(r=>r.id===id && r[field]!==value?{...r,[field]:value,Verification_Status:"Pending"}:r));
  const cancelEdit = (id:string,field:EditableField,value:string,status:string) => setRows(prev=>prev.map(r=>r.id===id?{...r,[field]:value,Verification_Status:status}:r));
  useEffect(()=>{
    if(!focusNew.current) return;
    const el = document.getElementById(`pv-row-${focusNew.current}`)?.querySelector("textarea");
    if(el){el.focus();focusNew.current=null;}
  },[rows,filter]);
  const selectRow = (r:Parameter) => {
    pendingLocate.current={id:r.id,page:r.Page_No};
    setLocateRequest(n=>n+1);
    setSelected(r.id);
    if(r.Page_No!==page){setPage(r.Page_No);setPdfSize(null);}
  };
  // Scroll only the PDF pane, after PdfCanvas reports the rendered page size.
  useEffect(()=>{
    const request=pendingLocate.current;
    if(!request || request.id!==selected || request.page!==page || !pdfSize) return;
    const frame=requestAnimationFrame(()=>{
      if(pendingLocate.current!==request) return;
      const pane=measureRef.current;
      if(!pane) return;
      const boxes=Array.from(pane.querySelectorAll<HTMLElement>(".pv-pdf > .pv-box"));
      if(!boxes.length){pendingLocate.current=null;return;}
      const rects=boxes.map(box=>box.getBoundingClientRect());
      const anchor=rects[0];
      const union={left:Math.min(...rects.map(r=>r.left)),right:Math.max(...rects.map(r=>r.right)),top:Math.min(...rects.map(r=>r.top)),bottom:Math.max(...rects.map(r=>r.bottom))};
      const viewport=pane.getBoundingClientRect();
      const left=union.right-union.left<=pane.clientWidth-24? (union.left+union.right)/2 : (anchor.left+anchor.right)/2;
      const top=union.bottom-union.top<=pane.clientHeight-24? (union.top+union.bottom)/2 : (anchor.top+anchor.bottom)/2;
      pane.scrollTo({left:Math.max(0,pane.scrollLeft+left-viewport.left-pane.clientLeft-pane.clientWidth/2),top:Math.max(0,pane.scrollTop+top-viewport.top-pane.clientTop-pane.clientHeight/2),behavior:"auto"});
      pendingLocate.current=null;
    });
    return ()=>cancelAnimationFrame(frame);
  },[selected,page,pdfSize,locateRequest]);
  const dirty = savedRows.current !== null && rows !== savedRows.current;
  // All review actions use the same persistence and response handling.
  const persistReview = async (
    action: "save" | "check" | "validate",
    acknowledgeWarnings = false
  ) => {
    if (!filename || saving || inFlight.current) return;

    inFlight.current = true;
    const snapshot = rows;
    setSaving(true);
    setSaveState("saving");
    setSaveError("");
    setMessage("");

    try {
      const response = await fetch("/api/parameters", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          file: filename,
          rows: snapshot,
          action,
          acknowledgeWarnings,
        }),
      });

      if (!response.ok) throw new Error(await response.text());

      const result: SaveResponse = await response.json();
      if (!result.ok || !result.status || !Array.isArray(result.rows)) {
        throw new Error("Unexpected save response. Check the deployed parameters API and reload the document before retrying.");
      }

      const persistedRows = result.rows;
      setSortUndo(null);
      savedRows.current = persistedRows;
      setRows(current => current === snapshot ? persistedRows : current);
      setDocumentStatus(result.status);
      setSaveState("saved");

      if (action === "check") {
        setMessage(result.status === "All verified"
          ? "Document is already validated."
          : "Check completed. Ready to validate.");
      }
      if (action === "validate") {
        setValidationOpen(false);
        setValidationDetails(false);
        setMessage("Document validated and saved successfully.");
      }
    } catch (e) {
      setSaveError(String(e));
      setSaveState("error");
      setMessage(`${action === "check" ? "Check" : action === "validate" ? "Validation" : "Save"} failed: ${String(e)}`);
    } finally {
      inFlight.current = false;
      setSaving(false);
    }
  };

  const saveChanges = async () => {
    if (!dirty) return;
    await persistReview("save");
  };

  const checkDocument = async () => {
    if (!filename || saving || inFlight.current || !live.length) return;
    setValidationOpen(true);
    setValidationDetails(false);
    const found = validateRecords(live);
    const errorCount = found.filter(issue => issue.level === "error").length;
    const warningCount = found.filter(issue => issue.level === "warning").length;
    if (errorCount) {
      setValidationDetails(true);
      setMessage(`Resolve ${errorCount} structural errors before proceeding.`);
      return;
    }
    if (warningCount) {
      setValidationDetails(true);
      if (!window.confirm(`${warningCount} warnings found.\n\nAcknowledge warnings and save the checked document?`)) return;
    }
    await persistReview("check", warningCount > 0);
  };

  const validateAll = async () => {
    if (!filename || saving || inFlight.current || !live.length) return;
    if (dirty || documentStatus !== "Ready to validate") {
      setMessage("Run Check before validating this document.");
      return;
    }
    if (!window.confirm(`Validate all ${live.length} active parameters?\n\nConfirm that you have reviewed the extracted data against the source document.`)) return;
    await persistReview("validate");
  };
  useEffect(()=>{
    const handler=(e:BeforeUnloadEvent)=>{
      if(dirty||inFlight.current){e.preventDefault();e.returnValue="";}
    };
    window.addEventListener("beforeunload",handler);
    return ()=>window.removeEventListener("beforeunload",handler);
  },[dirty]);
  const sortingDisabled = saving || !!filter || inFlight.current;
  const canSort = (source:string,target:string,after:boolean) => reorderParameters(rows,source,target,after)!==rows;
  const sortRow = (source:string,target:string,after:boolean) => {
    if(sortingDisabled || inFlight.current) return;
    const next=reorderParameters(rows,source,target,after);
    if(next===rows)return;
    setSortUndo({before:rows,after:next});setRows(next);
    setMessage("Order changed. Click Save Changes to keep the new order.");
  };
  const sortHandle = (r:Parameter) => <SortHandle id={r.id} name={r.Parameter} disabled={sortingDisabled} canDrop={canSort} onDrop={sortRow} />;
  const rowNumbers = new Map(live.map((r,i)=>[r.id,i+1]));
  const visible = live.filter(r=>`${r.Parameter} ${r.Value} ${r.Section} ${r.Condition} ${r.Tag_No} ${r.Table_Title||""} ${(r.Table_Headers||[]).join(" ")} ${(r.Table_Values||[]).join(" ")}`.toLowerCase().includes(filter.toLowerCase()));
  // Keep source reading order. Repeated section names in non-adjacent areas remain separate blocks.
  const tableMembers = new Map<string,Parameter[]>();
  for(const r of live) if(r.Table_ID) tableMembers.set(r.Table_ID,[...(tableMembers.get(r.Table_ID)||[]),r]);
  const matchedTables = new Set(visible.flatMap(r=>r.Table_ID?[r.Table_ID]:[]));
  const shown = live.filter(r=>visible.includes(r)||(r.Table_ID&&matchedTables.has(r.Table_ID)));
  const runs: {key:string; name:string; mixed:boolean; members:Parameter[]}[]=[];
  for(const r of shown){
    const names=r.Table_ID?new Set((tableMembers.get(r.Table_ID)||[r]).map(x=>x.Section||"")):new Set([r.Section||""]);
    const mixed=names.size>1;
    const name=mixed?"":(names.values().next().value||"");
    const prior=runs[runs.length-1];
    if(prior&&prior.name===name&&prior.mixed===mixed&&(!mixed||prior.members[0].Table_ID===r.Table_ID)) prior.members.push(r);
    else runs.push({key:r.id,name,mixed,members:[r]});
  }
  const toggleGroup=(members:Parameter[],checkedNow:boolean)=>{
    const ids=new Set(members.map(r=>r.id));
    setChecked(old=>checkedNow?[...new Set([...old,...ids])]:old.filter(id=>!ids.has(id)));
  };
  const jumpToIssue = (id:string) => {
    const row=live.find(r=>r.id===id); if(!row)return;
    setFilter(""); setCollapsed([]); selectRow(row);
    requestAnimationFrame(()=>requestAnimationFrame(()=>document.getElementById(`pv-row-${id}`)?.scrollIntoView({block:"nearest"})));
  };
  const pdfUrl = filename ? `/api/pdf?file=${encodeURIComponent(filename)}` : "";
  return <div className="pv-root"><style>{css}</style>
    {excelOpen&&<ExcelExport rows={rows} filename={filename} dirty={dirty} onClose={()=>setExcelOpen(false)}/>}
    <div className="pv-header">
      <div className="pv-heading"><button className="pv-button pv-back" disabled={saving||saveState==="saving"} onClick={()=>{if(inFlight.current)return;if(dirty&&!window.confirm("Discard unsaved changes and return to datasheets?"))return;const target=new URLSearchParams(window.location.search).get("returnTo");window.location.assign(target?.startsWith("/datasheets?")?target:"/datasheets");}}><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M19 12H5m7 7-7-7 7-7"/></svg>Back to datasheets</button><h1 className="pv-title">Parameter Verification</h1></div>
      <div className="pv-document-heading"><label className="pv-field-label">Document</label><div>{filename||"No document loaded"}</div></div>
    </div>
    <div className="pv-main">
      <section className="pv-card"><div className="pv-bar"><div><div className="pv-label">Source document</div><div className="pv-muted">Page {page} of {pages}</div></div>
        <div style={{display:"flex",gap:6,alignItems:"center"}}>
          <button className="pv-button" onClick={()=>{pendingLocate.current=null;setPage(Math.max(1,page-1));setPdfSize(null)}} disabled={page<=1}>◀</button>
          <button className="pv-button" onClick={()=>{pendingLocate.current=null;setPage(Math.min(pages,page+1));setPdfSize(null)}} disabled={page>=pages}>▶</button>
          <button className="pv-button" onClick={()=>setZoom(v=>Math.max(.5,v-.25))}>−</button><span className="pv-count">{Math.round(zoom*100)}%</span><button className="pv-button" onClick={()=>setZoom(v=>Math.min(5,v+.25))}>+</button>
          <button className="pv-button" onClick={()=>setZoom(1)}>Fit</button>
        </div></div>
        <div className="pv-toolbar"><button className="pv-button" aria-pressed={panMode} onClick={()=>setPanMode(true)} style={panMode?{background:"#171717",color:"white"}:undefined}>Pan</button><button className="pv-button" aria-pressed={!panMode} onClick={()=>setPanMode(false)} style={!panMode?{background:"#171717",color:"white"}:undefined}>Select text</button><select aria-label="PDF highlights" className="pv-select" style={{width:"auto"}} value={highlight} onChange={e=>setHighlight(e.target.value)}><option value="yellow">Yellow highlight</option><option value="outline">Outline</option><option value="corners">Corners</option><option value="none">No highlight</option></select><span className="pv-muted">Pinch to zoom in Pan mode</span></div>
        <div ref={measureRef} className="pv-preview-scroll" data-pan={panMode} data-highlight={highlight}>
          {filename ? <div className="pv-pdf">
            <PdfCanvas key={filename} url={pdfUrl} page={page} width={Math.round(pdfWidth*zoom)} onPages={setPages} onSize={setPdfSize} />
            {active?.Page_No===page && <><Bounds bbox={active.Parameter_BBox} size={pdfSize} kind="param"/><Bounds bbox={active.Table_ID?null:active.Value_BBox} size={pdfSize} kind="value"/></>}
          </div>:<div>No PDF selected</div>}
        </div><div className="pv-legend"><span><i className="pv-dot" style={{background:"#2563eb"}}/>Parameter location</span><span><i className="pv-dot" style={{background:"#169b51"}}/>Value location</span></div>
      </section>
      <section className="pv-card">
        <nav className="pv-review-tabs" aria-label="Review workspace">
          <button type="button" aria-pressed={activeTab==="parameters"} onClick={()=>setActiveTab("parameters")}>Extracted Parameters</button>
          <button type="button" aria-pressed={activeTab==="cfihos"} onClick={()=>setActiveTab("cfihos")}>CFIHOS Mapping</button>
        </nav>
        <div style={{display:activeTab==="cfihos"?"contents":"none"}}><CfihosMapping key={filename} filename={filename} sourceDirty={dirty} rows={live} onLocate={selectRow} /></div>
        <div style={{display:activeTab==="parameters"?"contents":"none"}}>
        <div className="pv-bar"><div><div className="pv-label">Extracted parameters</div><div className="pv-muted">
  {live.length} active records •{" "}
  {rows.filter(r => r.Is_Deleted).length} removed
</div>
<div
  className="pv-document-status"
  data-status={dirty ? "In progress" : documentStatus}
>
  <span className="pv-status-dot" />
  {dirty ? "In progress" : documentStatus}
</div></div><div className="pv-validation-controls">
          {validationOpen&&<span role="status" title={`${live.length} records checked; ${issueIds.size} need review. Structural validation only; OCR accuracy is not checked.`}>
            {issues.length?<button type="button" className="pv-validation-result clickable" style={{color:errors?"#b91c1c":"#92400e"}} aria-expanded={validationDetails} onClick={()=>setValidationDetails(v=>!v)}>{errors} errors · {issues.length-errors} warnings {validationDetails?"▴":"▾"}</button>:<span className="pv-validation-result" style={{color:"#15803d"}}>✓ No structural issues</span>}
          </span>}
          <button type="button" className="pv-icon-button pv-save-button" title="Preview and export Excel" aria-label="Preview and export Excel" disabled={!filename||saving||saveState==="saving"} onClick={()=>setExcelOpen(true)}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 3h9l4 4v14H6zM15 3v5h4M9 11h7v7H9zM9 14.5h7M12.5 11v7"/></svg></button>
          <button type="button" className="pv-icon-button pv-save-button" title={dirty?"Save changes":"No unsaved changes"} aria-label="Save changes" disabled={!filename||saving||!dirty||saveState==="saving"} onClick={()=>void saveChanges()}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h12l4 4v12a2 2 0 0 1-2 2Z"/><path d="M7 3v6h10V3M7 21v-8h10v8"/></svg></button>
          <button
            className="pv-button pv-check-button"
            disabled={!filename || saving || !live.length}
            onClick={() => {
              if (validationOpen && !dirty && (documentStatus === "Ready to validate" || documentStatus === "All verified")) {
                setValidationOpen(false);
                setValidationDetails(false);
              } else {
                void checkDocument();
              }
            }}
          >
            <svg
              viewBox="0 0 24 24"
              aria-hidden="true"
            >
              <path d="m3 6 2 2 4-4" />
              <path d="M11 6h10" />
              <path d="m3 16 2 2 4-4" />
              <path d="M11 16h10" />
            </svg>

            {validationOpen && !dirty && (documentStatus === "Ready to validate" || documentStatus === "All verified") ? "Close Check" : "Check"}
          </button>

          <button
            className="pv-button pv-validate-button"
            disabled={
              !filename ||
              saving ||
              saveState === "saving" ||
              live.length === 0 ||
              dirty ||
              documentStatus !== "Ready to validate"
            }
            title={dirty ? "Run Check after editing" : documentStatus === "All verified" ? "Document already validated" : "Run Check before final approval"}
            onClick={() => void validateAll()}
          >
            <svg
              viewBox="0 0 24 24"
              aria-hidden="true"
            >
              <path d="m2 12 5 5L17 7" />
              <path d="m12 17 10-10" />
            </svg>

            {documentStatus === "All verified" && !dirty ? "Validated" : "Validate"}
          </button>
        </div></div>
        <fieldset disabled={saving} style={{border:0,padding:0,margin:0,minWidth:0,display:"contents"}}>
        <div className="pv-toolbar">
          <input className="pv-input" aria-label="Search extracted parameters" placeholder="Search parameters…" value={filter} onChange={e=>setFilter(e.target.value)}/>
          <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",gap:8}}><span className="pv-muted">{filter?"Clear search to reorder parameters.":"Drag the grip to reorder within a section or table."}</span><button type="button" className="pv-button" disabled={saving||!sortUndo||rows!==sortUndo.after} onClick={()=>{if(sortUndo&&rows===sortUndo.after){setRows(sortUndo.before);setSortUndo(null);setMessage("Last reorder undone.");}}}>Undo sort</button></div>
          {checked.length>0&&<div className="pv-selection">
            <span className="pv-muted">{checked.length} selected</span>
            <button className="pv-button" title="Requires consecutive rows on the same page and section" disabled={saving||!contiguous||!!filter} onClick={()=>{setHeaders(["",""]);setFirstHeader(false);setSectionOpen(false);setConfig(true);}}>Convert to table</button>
            <button className="pv-button" disabled={saving||!selectedRows.length||!!filter} onClick={()=>{setSectionName("");setConfig(false);setSectionOpen(true);}}>Assign section</button>
            <button className="pv-button" aria-label="Clear selection" title="Clear selection" onClick={()=>{setChecked([]);setConfig(false);setSectionOpen(false);}}>×</button>
          </div>}
        </div>
        {validationOpen&&validationDetails&&!!issues.length&&<div className="pv-validation">
          {validationDetails&&!!issues.length&&<div style={{maxHeight:160,overflow:"auto",marginTop:6}}>{issues.map((issue,i)=><div key={`${issue.code}-${i}`} style={{borderTop:"1px solid #e2e8f0",padding:"7px 0",fontSize:12}}><div style={{color:issue.level==="error"?"#b91c1c":"#92400e"}}>{issue.level==="error"?"Error":"Review"}: {issue.message}</div><div style={{display:"flex",gap:6,flexWrap:"wrap",marginTop:4}}>{issue.ids.map(id=><button key={id} className="pv-button" style={{padding:"3px 7px",fontSize:11}} onClick={()=>jumpToIssue(id)}>Go to row {rowNumbers.get(id)}</button>)}</div></div>)}</div>}
        </div>}
        {sectionOpen&&<div style={{padding:12,borderTop:"1px solid #e2e8f0",display:"grid",gap:8}}>
          <strong>Assign section to selected records</strong>
          <label className="pv-muted">Section name<input className="pv-input" list="pv-section-names" value={sectionName} onChange={e=>setSectionName(e.target.value)} placeholder="Enter or choose an existing section"/></label>
          <datalist id="pv-section-names">{[...new Set(live.map(r=>r.Section).filter(Boolean))].map(n=><option key={n} value={n}/>)}</datalist>
          <span className="pv-muted">Leave blank to remove section grouping. Existing tables are assigned as a whole.</span>
          <div style={{display:"flex",gap:8}}><button className="pv-button pv-primary" disabled={saving||!sectionSelection.size} onClick={assignSection}>Apply section</button><button className="pv-button" onClick={()=>setSectionOpen(false)}>Cancel</button></div>
        </div>}
        {config&&<div style={{padding:12,borderTop:"1px solid #e2e8f0",display:"grid",gap:8}}>
          <strong>Configure value columns</strong>
          {headers.map((h,i)=><div key={i} style={{display:"flex",gap:6}}><input className="pv-input" value={h} placeholder={`Column ${i+1} name`} onChange={e=>setHeaders(old=>old.map((x,j)=>i===j?e.target.value:x))}/><button className="pv-button" disabled={headers.length<=2} onClick={()=>setHeaders(old=>old.filter((_,j)=>j!==i))}>−</button></div>)}
          <button className="pv-button" disabled={headers.length>=30} onClick={()=>setHeaders(old=>[...old,""])}>+ Column</button>
          <label className="pv-muted"><input type="checkbox" checked={firstHeader} onChange={e=>setFirstHeader(e.target.checked)}/> First selected row is a header, not a parameter (remove it from active records)</label>
          <div style={{display:"flex",gap:8}}><button className="pv-button pv-primary" onClick={convert} disabled={saving}>Create table</button><button className="pv-button" onClick={()=>setConfig(false)}>Cancel</button></div>
        </div>}
        <div className="pv-table-scroll"><table className="pv-table" style={{minWidth:550}}>
          <colgroup><col style={{width:50}}/><col style={{width:32}}/><col style={{width:"29%"}}/><col style={{width:"18%"}}/><col/><col style={{width:65}}/><col style={{width:82}}/></colgroup>
          <thead><tr><th></th><th>No.</th><th>Parameter</th><th title="Original condition or column name">Context</th><th>Value</th><th>Unit</th><th>Actions</th></tr></thead>
          <tbody>{runs.map(run=><Fragment key={run.key}>
          {(!!run.name||run.mixed)&&<tr><td colSpan={7} style={{background:"#e8eef6",padding:"7px 6px"}}><div style={{display:"flex",alignItems:"center",gap:6}}>
            <input type="checkbox" aria-label={`Select section ${run.name||"Unassigned"}`} disabled={saving||!!filter} checked={run.members.every(r=>checked.includes(r.id))} onChange={e=>toggleGroup(run.members,e.target.checked)}/>
            <button className="pv-icon-button" title="Expand or collapse section" aria-expanded={!collapsed.includes(run.key)} onClick={()=>setCollapsed(old=>old.includes(run.key)?old.filter(x=>x!==run.key):[...old,run.key])}>{collapsed.includes(run.key)?"▸":"▾"}</button>
            <strong style={{flex:1}}>{run.mixed?"Mixed sections — assign a section":run.name||"Unassigned section"}</strong><span className="pv-muted">{run.members.length} records</span>
            <button className="pv-button" style={{padding:"3px 7px",fontSize:11}} disabled={saving||!!filter} onClick={()=>{setChecked(run.members.map(r=>r.id));setSectionName(run.name);setSectionOpen(true);}}>Edit section</button>
            {run.name&&!run.mixed&&<button type="button" className="pv-icon-button pv-icon-delete" title="Delete section only (keep all parameters)" aria-label={`Delete section ${run.name} only`} disabled={saving||!!filter} onClick={()=>deleteSectionOnly(run.name,run.members)}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 6h18M8 6V4h8v2M5 6l1 14h12l1-14M10 10v6M14 10v6"/></svg></button>}
          </div></td></tr>}
          {((!run.name&&!run.mixed)||!collapsed.includes(run.key)||!!filter)&&run.members.map(r=>{
          if(r.Table_ID){
            const group=tableMembers.get(r.Table_ID)||[r];
            if(group[0].id!==r.id)return null;
            const names=r.Table_Headers||[];
            return <tr key={r.Table_ID}><td colSpan={7} style={{padding:"10px 0"}}><div style={{border:"1px solid #cbd5e1",borderRadius:6,overflow:"auto"}}>
              <div style={{padding:8,display:"flex",gap:8,alignItems:"center",flexWrap:"wrap"}}><input type="checkbox" title="Select entire table for section assignment" aria-label="Select entire table" checked={group.every(x=>checked.includes(x.id))} disabled={saving||!!filter} onChange={e=>toggleGroup(group,e.target.checked)}/><strong>{r.Table_Title||"Multi-value table"}</strong><button className="pv-button" disabled={saving} onClick={()=>setManage({id:r.Table_ID!,title:r.Table_Title||"Multi-value table",columns:names.map((name,index)=>({name,index}))})}>Manage columns</button><button className="pv-button" disabled={saving||!canMove(r.Table_ID!)} title="Select adjacent ordinary rows on the same page and section first" onClick={()=>moveInto(r)}>Move selected here ({selectedRows.length})</button><button className="pv-button" disabled={saving} onClick={()=>ungroup(r.Table_ID!)}>Ungroup</button></div>
              {manage?.id===r.Table_ID&&<div style={{padding:10,display:"grid",gap:6,background:"#f8fafc"}}><label className="pv-muted">Table title<input className="pv-input" value={manage.title} disabled={saving} onChange={e=>setManage(m=>m?{...m,title:e.target.value}:m)}/></label><strong>Value columns</strong>{manage.columns.map((c,i)=><div key={i} style={{display:"flex",gap:6}}><input className="pv-input" value={c.name} placeholder="Enter column name" disabled={saving} onChange={e=>setManage(m=>m?{...m,columns:m.columns.map((x,j)=>j===i?{...x,name:e.target.value}:x)}:m)}/><button className="pv-button pv-icon-delete" disabled={saving||manage.columns.length<=2} title="Remove column" onClick={()=>setManage(m=>m?{...m,columns:m.columns.filter((_,j)=>j!==i)}:m)}>×</button></div>)}<button className="pv-button" disabled={saving||manage.columns.length>=30} onClick={()=>setManage(m=>m?{...m,columns:[...m.columns,{index:-1,name:""}]}:m)}>+ Add another column</button><div style={{display:"flex",gap:6}}><button className="pv-button pv-primary" disabled={saving} onClick={applyColumns}>Apply changes</button><button className="pv-button" onClick={()=>setManage(null)}>Cancel</button></div></div>}
              <table className="pv-table" style={{minWidth:Math.max(500,300+names.length*100),tableLayout:"auto"}}><thead><tr><th>Parameter</th><th>Unit</th>{names.map((h,j)=><th key={j}>{h}</th>)}<th title="One value across all columns">Shared</th><th>Actions</th></tr></thead><tbody>
              {group.map(x=><tr key={x.id} data-pv-sort-id={x.id} id={`pv-row-${x.id}`} className={x.id===selected?"active":""} onClick={()=>selectRow(x)}>
              {(["Parameter","Unit"] as EditableField[]).map(field=><td key={field}><div className="pv-sort-cell">{field==="Parameter"&&sortHandle(x)}<EditableCell row={x} field={field} disabled={saving} onSelect={()=>selectRow(x)} onChange={v=>update(x.id,field,v)} onCancel={(v,status)=>cancelEdit(x.id,field,v,status)}/></div></td>)}
              {(x.Table_Shared?[0]:names.map((_,j)=>j)).map(j=><td key={j} colSpan={x.Table_Shared?names.length:1}><input className="pv-cell" aria-label={`${x.Parameter} ${x.Table_Shared?"shared value":names[j]}`} value={x.Table_Values?.[j]||""} placeholder="—" disabled={saving} onFocus={()=>selectRow(x)} onChange={e=>{const vals=names.map((_,k)=>k===j?e.target.value:x.Table_Values?.[k]||"");changeTable(x.id,{Table_Values:vals});}}/></td>)}
              <td><input type="checkbox" title="One value across all columns" aria-label={`Shared value for ${x.Parameter}`} checked={!!x.Table_Shared} disabled={saving} onChange={e=>{if(e.target.checked && (x.Table_Values||[]).slice(1).some(v=>v.trim())){setMessage("Clear the other value cells before marking this row shared.");return;}changeTable(x.id,{Table_Shared:e.target.checked});}}/></td>
              <td><div className="pv-cell-actions"><button className="pv-icon-button pv-icon-add" title="Insert below" disabled={saving} onClick={e=>{e.stopPropagation();insert(x);}}>+</button><button className="pv-icon-button pv-icon-delete" title="Remove parameter" disabled={saving} onClick={e=>{e.stopPropagation();remove(x);}}>×</button><button className="pv-icon-button" title="Move parameter out of table" aria-label="Move parameter out of table" disabled={saving} onClick={e=>{e.stopPropagation();moveOut(x);}}>↗</button></div></td></tr>)}
              </tbody></table></div></td></tr>;
          }
          return <tr key={r.id} data-pv-sort-id={r.id} id={`pv-row-${r.id}`} className={r.id===selected?"active":""} onClick={()=>selectRow(r)}>
            <td><div className="pv-sort-cell">{sortHandle(r)}<input type="checkbox" aria-label={`Select ${r.Parameter}`} checked={checked.includes(r.id)} disabled={saving} onClick={e=>e.stopPropagation()} onChange={e=>setChecked(old=>e.target.checked?[...old,r.id]:old.filter(id=>id!==r.id))}/></div></td>
            <td className="pv-muted" title={`Page ${r.Page_No} · Source row ${r.Source_Row}`}>{rowNumbers.get(r.id)}</td>
            {(["Parameter","Condition","Value","Unit"] as EditableField[]).map(field=><td key={field}><EditableCell row={r} field={field} disabled={saving} onSelect={()=>selectRow(r)} onChange={v=>update(r.id,field,v)} onCancel={(v,status)=>cancelEdit(r.id,field,v,status)}/></td>)}
            <td><div className="pv-cell-actions">
              <button type="button" className="pv-icon-button pv-icon-add" title="Insert parameter below" aria-label={`Insert below ${r.Parameter || "new parameter"}`} disabled={saving} onClick={e=>{e.stopPropagation();insert(r);}}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg></button>
              <button type="button" className="pv-icon-button pv-icon-delete" title="Remove parameter" aria-label={`Remove ${r.Parameter || "new parameter"}`} disabled={saving} onClick={e=>{e.stopPropagation();remove(r);}}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 6h18M8 6V4h8v2M5 6l1 14h12l1-14M10 10v6M14 10v6"/></svg></button>
            </div></td>
          </tr>;})}</Fragment>)}</tbody>
        </table>{!visible.length&&<div className="pv-muted" style={{padding:12}}>No matching fields</div>}
        {!live.length&&!filter&&<button className="pv-button" disabled={!filename||saving} onClick={()=>insert()}>+ Insert first parameter</button>}
        {!!live.length&&!filter&&<button className="pv-button pv-insert-first" disabled={saving} onClick={()=>{const first=live[0];const newRow:Parameter={...first,Table_ID:undefined,Table_Title:undefined,Table_Headers:undefined,Table_Values:undefined,Table_Shared:undefined,id:crypto.randomUUID(),Parameter:"",Value:"",Unit:"",Condition:"",Raw_Value:"",Parameter_BBox:null,Value_BBox:null,Source_Row:0,Verification_Status:"Pending",Review_Flag:"Manual entry",Is_Manual:true,Is_Deleted:false};focusNew.current=newRow.id;setRows(old=>[newRow,...old]);selectRow(newRow);}}>+ Insert at beginning</button>}
        </div>
        {rows.some(r=>r.Is_Deleted)&&<details className="pv-removed"><summary>Removed parameters ({rows.filter(r=>r.Is_Deleted).length})</summary>{rows.filter(r=>r.Is_Deleted).map(r=><div key={r.id} style={{display:"flex",justifyContent:"space-between",padding:4}}><span>{r.Parameter}</span><button className="pv-button" disabled={saving} onClick={()=>setRows(old=>old.map(x=>x.id===r.id?{...x,Is_Deleted:false,Verification_Status:"Pending"}:x))}>Restore</button></div>)}</details>}
        </fieldset>
        <div className="pv-footer">
          <span title={active?.Review_Flag||undefined}>{active?`Page ${active.Page_No} · Source row ${active.Source_Row}${!validBounds(active.Parameter_BBox)&&(active.Table_ID||!validBounds(active.Value_BBox))?" · No source bounding box":""}`:"Select a row to locate it in the PDF"}</span>
          <span role="status" style={{color:saveState==="error"?"#b91c1c":undefined}}>
            {saveState==="error"?<span>Request failed: {saveError} — retry the action or reload</span>:saveState==="saving"?"Saving…":dirty?"Unsaved changes":filename?"✓ All changes saved":""}
          </span>
        </div>
        {message&&<div className="pv-status" role="status">{message}</div>}
        </div>
      </section>
    </div>
  </div>;
}
