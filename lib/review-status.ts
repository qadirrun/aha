export type ReviewStatus = "Not started" | "In progress" | "Ready to validate" | "All verified" | "Unavailable";
export type ReviewRow = {Is_Deleted?:unknown; Is_Manual?:unknown; Verification_Status?:unknown; Document_Review_Status?:unknown};
export function reviewStatus(rows: ReviewRow[]): ReviewStatus {
  const active=rows.filter(r=>!r.Is_Deleted);
  if(active.length && rows.every(r=>r.Document_Review_Status==="All verified") && active.every(r=>r.Verification_Status==="Verified")) return "All verified";
  if(active.length && rows.every(r=>r.Document_Review_Status==="Ready to validate")) return "Ready to validate";
  if(rows.some(r=>r.Document_Review_Status==="In progress"||r.Document_Review_Status==="Ready to validate"||r.Document_Review_Status==="All verified"||r.Verification_Status==="Verified"||r.Is_Manual||r.Is_Deleted)) return "In progress";
  return "Not started";
}
