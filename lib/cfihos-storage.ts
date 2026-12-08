// Shared, browser-safe mapping schema. Do not import storage.ts in client components.
import type { Property } from './cfihos-matcher';
export type SavedMapping = { id:string; kind?:'property'|'uom'; code:string; fingerprint:string; property:Property };
export function sourceFingerprint(r:Record<string,unknown>):string {
  return JSON.stringify([
    r.Parameter ?? '', r.Section ?? '', r.Condition ?? '', r.Unit ?? '',
    r.Tag_No ?? '', r.Page_No ?? null, r.Table_ID ?? null,
    r.Table_Headers ?? [], r.Table_Shared === true, r.Value ?? '', r.Table_Values ?? [],
  ]);
}
