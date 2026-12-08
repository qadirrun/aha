export type Property = {
  code: string;
  name: string;
  description: string;
  category: string;
};
export type Source = {
  id: string;
  Parameter: string;
  Section?: string;
  Condition?: string;
  Unit?: string;
  Table_Headers?: string[];
};
export type Candidate = Property & { score: number; method: string };
export type Match = {
  id: string;
  candidates: Candidate[];
  status: "suggested" | "review" | "unmatched";
};
const aliases: Record<string, string> = {
  mat: "material",
  temp: "temperature",
  press: "pressure",
  dia: "diameter",
  nom: "nominal",
  oper: "operating",
  max: "maximum",
  min: "minimum",
  conn: "connection",
  qty: "quantity",
  mfr: "manufacturer",
};
function normalize(s: string) {
  return s
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((t) => aliases[t] || t)
    .join(" ");
}
const words = (s: string) => new Set(normalize(s).split(" ").filter(Boolean));
function dice(a: Set<string>, b: Set<string>) {
  let n = 0;
  for (const t of a) if (b.has(t)) n++;
  return a.size + b.size ? (2 * n) / (a.size + b.size) : 0;
}
function grams(s: string) {
  const g = new Set<string>();
  for (let i = 0; i < s.length - 1; i++) g.add(s.slice(i, i + 2));
  return g;
}
const stop = new Set([
  "the",
  "a",
  "an",
  "of",
  "and",
  "or",
  "is",
  "to",
  "for",
  "in",
  "on",
  "as",
  "at",
  "by",
  "be",
  "with",
]);
function content(s: string) {
  return new Set([...words(s)].filter((t) => !stop.has(t)));
}
export function createMatcher(properties: Property[]) {
  const index = properties.map((p) => ({
    p,
    n: normalize(p.name),
    tokens: words(p.name),
    grams: grams(normalize(p.name)),
    description: content(p.description),
  }));
  return (row: Source): Match => {
    const n = normalize(row.Parameter);
    if (!n) return { id: row.id, candidates: [], status: "unmatched" };
    const tokens = words(n),
      ng = grams(n),
      context = content(
        [row.Section, row.Condition, ...(row.Table_Headers || [])]
          .filter(Boolean)
          .join(" "),
      );
    const ranked: Candidate[] = [];
    for (const x of index) {
      const exact = n === x.n;
      const lexical = dice(tokens, x.tokens);
      const chars = dice(ng, x.grams);
      const base = 0.65 * lexical + 0.35 * chars;
      // Context may break a tie, but never creates a match by itself.
      let overlap = 0;
      for (const t of context)
        if (x.tokens.has(t) || x.description.has(t)) overlap++;
      const bonus = context.size
        ? Math.min(0.08, (0.08 * overlap) / context.size)
        : 0;
      const score = exact
        ? 100
        : Math.min(94, Math.round(100 * (base + bonus)));
      if (score >= 45)
        ranked.push({
          ...x.p,
          score,
          method: exact ? "Normalized exact name" : "Lexical + context",
        });
    }
    ranked.sort((a, b) => b.score - a.score || a.code.localeCompare(b.code));
    const candidates = ranked.slice(0, 5),
      top = candidates[0];
    return {
      id: row.id,
      candidates,
      status: !top
        ? "unmatched"
        : top.score >= 85 && top.score - (candidates[1]?.score ?? 0) >= 10
          ? "suggested"
          : "review",
    };
  };
}
