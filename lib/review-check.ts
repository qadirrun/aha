export type CheckRow = {id:string; File_Name:string; Is_Deleted?:boolean; Parameter?:string; Section?:string; Tag_No?:string; Condition?:string; Value?:string; Table_ID?:string; Table_Headers?:string[]; Table_Values?:string[]; Table_Shared?:boolean};
export type ValidationIssue = { code: string; level: "error" | "warning"; message: string; ids: string[] };
// Conservative normalization: punctuation at the end, case and whitespace only.
export function normalizeHeader(value: string | undefined) {
  return (value || "").normalize("NFKC").trim().toLowerCase().replace(/\s+/g, " ").replace(/[.]+$/, "").trim();
}
export function validateRecords(rows: CheckRow[]): ValidationIssue[] {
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

