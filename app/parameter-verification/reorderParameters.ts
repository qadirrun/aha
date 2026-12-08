// Reorder complete records; keep OCR coordinates, IDs and table values unchanged.
type Sortable = {id:string; Is_Deleted?:boolean; Table_ID?:string; Section?:string; Page_No:number; Tag_No?:string};
export function reorderParameters<T extends Sortable>(rows:T[], source:string,target:string,after:boolean):T[] {
  if(source===target)return rows;
  const a=rows.findIndex(r=>r.id===source&&!r.Is_Deleted), b=rows.findIndex(r=>r.id===target&&!r.Is_Deleted);
  if(a<0||b<0)return rows;
  const first=rows[a];
  const compatible=(r:T)=> !r.Is_Deleted && (r.Table_ID||"")===(first.Table_ID||"") && (r.Section||"")===(first.Section||"") && r.Page_No===first.Page_No && (r.Tag_No||"")===(first.Tag_No||"");
  // Do not move across a section, page, tag or table boundary (including intervening blocks).
  if(rows.slice(Math.min(a,b),Math.max(a,b)+1).some(r=>!r.Is_Deleted&&!compatible(r)))return rows;
  const destination=b+(after?1:0)-(a<b?1:0);
  if(destination===a)return rows;
  const next=rows.slice();next.splice(a,1);next.splice(destination,0,first);
  return next;
}
