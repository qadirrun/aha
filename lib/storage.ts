import { getCloudflareContext } from '@opennextjs/cloudflare';
import { readFile, writeFile, rename, mkdir, stat } from 'node:fs/promises';
import { randomUUID, createHash } from 'node:crypto';
import path from 'node:path';

type Obj = { text(): Promise<string>; uploaded: Date; etag: string };
type Bucket = { get(key:string):Promise<Obj|null>; put(key:string, value:string, options?:{onlyIf:{etagMatches:string}}):Promise<unknown> };
function bucket(): Bucket | undefined {
  let env: unknown;
  try { env = getCloudflareContext().env; } catch { return undefined; }
  const b = (env as {DATASET_STORAGE?:Bucket}).DATASET_STORAGE;
  if (!b) throw new Error('Missing DATASET_STORAGE R2 binding');
  return b;
}
export const cloudStorage = () => !!bucket();
export const missing = (e:unknown) => (e as NodeJS.ErrnoException).code === 'ENOENT';
export const docKey = (file:string) => 'data/documents/'+createHash('sha256').update(file).digest('hex')+'.jsonl';
export async function read(key:string) {
  const b=bucket();
  if(b){const obj=await b.get(key);if(!obj)throw Object.assign(new Error('Missing R2 object: '+key),{code:'ENOENT'});return {text:await obj.text(),updated:obj.uploaded.toISOString(),etag:obj.etag};}
  const p=path.join(process.cwd(),key);return {text:await readFile(p,'utf8'),updated:(await stat(p)).mtime.toISOString(),etag:undefined};
}
export async function save(key:string,text:string){
  const b=bucket();if(b){await b.put(key,text);return;}
  const p=path.join(process.cwd(),key);await mkdir(path.dirname(p),{recursive:true});const tmp=p+'.'+randomUUID()+'.tmp';await writeFile(tmp,text,'utf8');await rename(tmp,p);
}
export type SummaryRow={File_Name:string;Page_No?:unknown;Is_Deleted?:unknown;Is_Manual?:unknown;Verification_Status?:unknown};
export type Status =
  | 'Not started'
  | 'In progress'
  | 'Ready to validate'
  | 'All verified'
  | 'Unavailable';
export type Summary={file:string;parameters:number;verified:number;pages:number;status:Status;updated:string|null};
export function summarize(
  file: string,
  rows: SummaryRow[],
  updated: string | null,
  reviewStatus?: Status
): Summary {
  const active = rows.filter(r => !r.Is_Deleted);

  const verified = active.filter(
    r => r.Verification_Status === 'Verified'
  ).length;

  const defaultStatus: Status =
    active.length > 0 && verified === active.length
      ? 'All verified'
      : verified > 0 ||
          rows.some(r => r.Is_Manual || r.Is_Deleted)
        ? 'In progress'
        : 'Not started';

  return {
    file,
    parameters: active.length,
    verified,
    pages: rows.reduce(
      (n, r) => Math.max(n, Number(r.Page_No) || 0),
      0
    ),
    status: reviewStatus ?? defaultStatus,
    updated,
  };
}
export async function updateSummary(
  file: string,
  rows: SummaryRow[],
  reviewStatus?: Status
) {
  const b = bucket();

  if (!b) return;

  const key = 'data/documents/summaries.json';

  for (let i = 0; i < 5; i++) {
    const old = await read(key);

    const summaries = JSON.parse(old.text) as Summary[];

    const next = summarize(
      file,
      rows,
      new Date().toISOString(),
      reviewStatus
    );

    const idx = summaries.findIndex(
      s => s.file === file
    );

    if (idx < 0) {
      summaries.push(next);
    } else {
      summaries[idx] = next;
    }

    const result = await b.put(
      key,
      JSON.stringify(summaries),
      {
        onlyIf: {
          etagMatches: old.etag!,
        },
      }
    );

    if (result) return;
  }

  throw new Error(
    'Summary index update conflict; retry save'
  );
}
