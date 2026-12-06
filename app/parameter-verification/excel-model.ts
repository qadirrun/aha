// Export model. Pure functions; no API requests or mutation of verification records.
export type ExportRow = {
  id: string; File_Name: string; Page_No: number; Tag_No: string;
  Section: string; Parameter: string; Condition: string; Value: string; Unit: string;
  Verification_Status: string; Table_ID?: string; Table_Title?: string;
  Table_Headers?: string[]; Table_Values?: string[]; Table_Shared?: boolean;
  Is_Deleted?: boolean; Is_Manual?: boolean; Source_Row?: number; Raw_Value?: string;
  Parameter_BBox?: unknown; Value_BBox?: unknown; Review_Flag?: string;
};
export type Options = { section: boolean; unit: boolean; verifiedOnly: boolean };
export type Cell = string | number | null;
export type Issue = { message: string; wideOnly: boolean };
const text = (s: unknown) => typeof s === 'string' ? s : s == null ? '' : String(s);
const clean = (s: unknown) => text(s).normalize('NFKC').trim().replace(/\s+/g, ' ');
const norm = (s: unknown) => clean(s).toLowerCase().replace(/\.+$/, '').trim();
const bbox = (s: unknown) => s == null ? '' : JSON.stringify(s);
export function buildExport(rows: readonly ExportRow[], filename: string, options: Options) {
  const active = rows.filter(r => !r.Is_Deleted && (!options.verifiedOnly || r.Verification_Status === 'Verified'));
  const issues: Issue[] = [];
  const add = (message: string, wideOnly = false) => issues.push({message, wideOnly});
  const columns = new Map<string, {label: string; unit: string}>();
  const groups = new Map<string, {file: string; tag: string; values: Map<string, {value: string; id: string}>}>();
  const detailedHeaders = ['File Name','Equipment Tag','Page','Section','Parameter','Context','Value','Unit','Verification Status','Table Title','Table ID','Shared','Record ID','Source Row','Raw OCR Value (row)','Parameter BBox','Value BBox','Manual Entry','Review Flag'];
  const detailedRows: Cell[][] = [];
  const reserved = new Set(['File Name','Equipment Tag'].map(norm));
  const tableHeaders = new Map<string,string>();
  for (const r of active) {
    const file = r.File_Name || filename;
    const tag = text(r.Tag_No).trim();
    const parameter = clean(r.Parameter);
    const unit = text(r.Unit).trim();
    const label = parameter || `Unnamed row (${r.id})`;
    if (!norm(parameter)) add(`Missing parameter name: page ${r.Page_No}, record ${r.id}`);
    let entries: {context: string; value: string; shared: boolean}[];
    if (r.Table_ID) {
      const headers = r.Table_Headers || [], values = r.Table_Values || [];
      const normalized = headers.map(norm);
      if (headers.length < 2 || normalized.some(h => !h) || new Set(normalized).size !== headers.length || headers.length !== values.length || (r.Table_Shared && values.slice(1).some(v => text(v).trim()))) {
        add(`${label}: invalid table headers or value structure. Correct the table before exporting.`);
      }
      const signature = JSON.stringify(headers.map(clean));
      const prior = tableHeaders.get(r.Table_ID);
      if (prior !== undefined && prior !== signature) add(`${label}: column headers disagree with another row in the same table.`);
      tableHeaders.set(r.Table_ID,signature);
      entries = r.Table_Shared ? [{context:'',value:text(values[0]),shared:true}] : headers.map((h,i)=>({context:clean(h),value:text(values[i]),shared:false}));
    } else {
      entries = [{context:clean(r.Condition),value:text(r.Value),shared:false}];
    }
    const groupKey = JSON.stringify([file,tag]);
    let group = groups.get(groupKey);
    if (!group) { group={file,tag,values:new Map()}; groups.set(groupKey,group); }
    for (const e of entries) {
      const parts = [options.section ? clean(r.Section) : '', parameter, e.context].filter(Boolean);
      const heading = parts.join(' - ') + (options.unit && unit ? ` (${unit})` : '');
      // Normalize each component and actual Excel label; case and trailing dots
      // are conservative equivalence rules, not semantic name standardization.
      const key = norm(parts.map(p=>norm(p)).join(' - ') + (options.unit && unit ? ` (${unit})` : ''));
      if (reserved.has(key)) add(`Reserved metadata header: ${heading}. Rename the parameter or include its section/context.`,true);
      const previous = group.values.get(key);
      if (previous) add(`Duplicate header: ${heading} (${tag || 'no equipment tag'}). Records ${previous.id} and ${r.id}.`,true);
      else group.values.set(key,{value:e.value,id:r.id});
      const column = columns.get(key);
      // Do not silently combine different units, even when unit labels are omitted.
      if (column && column.unit !== unit) add(`Inconsistent units for ${heading}: ${column.unit || '(blank)'} vs ${unit || '(blank)'}.`,true);
      if (!column) columns.set(key,{label:heading,unit});
      detailedRows.push([file,tag,r.Page_No, text(r.Section),text(r.Parameter),e.context,e.value,unit,text(r.Verification_Status),text(r.Table_Title),text(r.Table_ID),e.shared?'Yes':'No',r.id,r.Source_Row??null,text(r.Raw_Value),bbox(r.Parameter_BBox),r.Table_ID?'':bbox(r.Value_BBox),r.Is_Manual?'Yes':'No',text(r.Review_Flag)]);
    }
  }
  // Different component combinations can produce the same literal header.
  const literalKeys = new Set<string>();
  for (const c of columns.values()) {
    const literal = norm(c.label);
    if (literalKeys.has(literal)) add(`Duplicate literal Excel header: ${c.label}.`,true);
    literalKeys.add(literal);
  }
  const wideHeaders = ['File Name','Equipment Tag',...Array.from(columns.values(), c=>c.label)];
  const wideRows: Cell[][] = Array.from(groups.values(),g=>[g.file,g.tag,...Array.from(columns.keys(),k=>g.values.get(k)?.value??null)]);
  if (!detailedRows.length) add('No active records match the selected export settings.');
  if (wideHeaders.length > 16384) add('Wide format exceeds the Excel limit of 16,384 columns.',true);
  if (wideRows.length >= 1048576) add('Wide format exceeds the Excel row limit.',true);
  if (detailedRows.length >= 1048576) add('Detailed format exceeds the Excel row limit.');
  for (const [matrix,wideOnly] of [[ [wideHeaders,...wideRows],true ],[[detailedHeaders,...detailedRows],false]] as const) {
    if (matrix.some(row=>row.some(v=>typeof v==='string'&&v.length>32767))) add('An Excel cell exceeds 32,767 characters. Shorten the text before exporting.',wideOnly);
  }
  return {wideHeaders,wideRows,detailedHeaders,detailedRows,issues,recordCount:active.length, valueCount:detailedRows.length, populatedCount:detailedRows.filter(r=>text(r[6]).trim()).length, pendingCount:active.filter(r=>r.Verification_Status!=='Verified').length, untaggedCount:active.filter(r=>!text(r.Tag_No).trim()).length};
}
