"use client";
import { useEffect, useState } from "react";
type Doc = {
  file: string;
  parameters: number;
  verified: number;
  pages: number;
  status: string;
  updated: string | null;
};
type Result = {
  counts: {
    BNCPP: number;
    BOCPP: number;
    UNCLASSIFIED: number;
  };

  stats: {
    total: number;
    verified: number;
    readyToValidate: number;
    progress: number;
    notStarted: number;
    unavailable: number;
  };

  rows: Doc[];
  total: number;
  page: number;
  totalPages: number;
  unclassified: string[];
};
export default function DatasheetTable() {
  const [group, setGroup] = useState("BNCPP"),
    [q, setQ] = useState(""),
    [status, setStatus] = useState("All"),
    [page, setPage] = useState(1),
    [ready, setReady] = useState(false),
    [data, setData] = useState<Result | null>(null),
    [error, setError] = useState(""),
    [loading, setLoading] = useState(true),
    [selected, setSelected] = useState<string[]>([]),
    [retry, setRetry] = useState(0);
  useEffect(() => {
    const p = new URLSearchParams(location.search);
    setGroup(p.get("group") === "BOCPP" ? "BOCPP" : "BNCPP");
    setQ(p.get("q") || "");
    setStatus(p.get("status") || "All");
    setPage(Math.max(1, Number(p.get("page")) || 1));
    setReady(true);
  }, []);
  const query = new URLSearchParams({
    group,
    q,
    status,
    page: String(page),
  }).toString();
  useEffect(() => {
    if (!ready) return;
    const controller = new AbortController();
    setLoading(true);
    setError("");
    history.replaceState(history.state, "", `/datasheets?${query}`);
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(`/api/documents?${query}`, {
          cache: "no-store",
          signal: controller.signal,
        });
        if (!res.ok) throw new Error(await res.text());
        const result: Result = await res.json();
        if (!controller.signal.aborted) setData(result);
      } catch (e) {
        if (!controller.signal.aborted) setError(String(e));
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }, 200);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query, ready, retry]);
  const rows = data?.rows || [];
  const all = rows.length > 0 && rows.every((r) => selected.includes(r.file));
  const open = (file: string) =>
    `/parameter-verification?${new URLSearchParams({ file, returnTo: `/datasheets?${query}` })}`;
  return (
    <main className="dm">
      <style>{` .dm{font:14px system-ui,sans-serif;color:#17253b;background:#f4f7fb;min-height:100vh;padding:28px;box-sizing:border-box}.dm h1{margin:0;font-size:26px}.dm p{color:#64748b}.dm button,.dm input,.dm select{font:inherit;border:1px solid #dbe2eb;border-radius:7px;background:white;padding:9px 12px;color:inherit}.dm button{cursor:pointer}.dm button:disabled{opacity:.45;cursor:default}.dm .tabs{display:flex;gap:24px;border-bottom:1px solid #dbe2eb;margin:22px 0}.dm .tabs button{border:0;border-radius:0;background:transparent;border-bottom:3px solid transparent;padding:12px 24px}.dm .tabs button.active{border-color:#171717;font-weight:700}.dm .stats{display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:12px;margin-bottom:20px}.dm .stat,.dm .panel{background:white;border:1px solid #dbe2eb;border-radius:10px;padding:16px}.dm .stat strong{display:block;font-size:26px;margin-top:8px}.dm .tools,.dm .foot{display:flex;gap:10px;align-items:center;flex-wrap:wrap}.dm .tools input{flex:1;min-width:180px}.dm .scroll{overflow:auto;margin:14px -16px}.dm table{border-collapse:collapse;width:100%;text-align:left;white-space:nowrap}.dm th,.dm td{padding:12px 14px;border-bottom:1px solid #e5e9ef}.dm th{background:#f1f5f9;color:#475569;font-size:12px}.dm a{color:#17253b;font-weight:600;text-decoration:none}.dm a:hover{text-decoration:underline}.dm .track{width:90px;height:5px;background:#e2e8f0;border-radius:4px;margin-top:5px}.dm .fill{height:5px;border-radius:4px;background:#475569}.dm .foot{justify-content:space-between;color:#64748b}.dm .warn{color:#92400e}.dm .ok{color:#166534}.dm .dm-status {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 5px 10px;
  border-radius: 999px;
  font-size: 12px;
  font-weight: 500;
  color: #737373;
  background: #f5f5f5;
  white-space: nowrap;
}

.dm .dm-status-dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: currentColor;
}

.dm .dm-status[data-status="All verified"] {
  color: #15803d;
  background: #ecfdf5;
}

.dm .dm-status[data-status="Ready to validate"] {
  color: #2563eb;
  background: #eff6ff;
}

.dm .dm-status[data-status="In progress"] {
  color: #b45309;
  background: #fffbeb;
}

.dm .dm-status[data-status="Not started"] {
  color: #737373;
  background: #f5f5f5;
}

.dm .dm-status[data-status="Unavailable"] {
  color: #dc2626;
  background: #fef2f2;
}`
        }</style>
      <h1>Datasheet Management</h1>
      <p>Engineering datasheet verification</p>
      <nav className="tabs" aria-label="Dataset">
        {["BNCPP", "BOCPP"].map((g) => (
          <button
            key={g}
            className={group === g ? "active" : ""}
            onClick={() => {
              setGroup(g);
              setPage(1);
              setQ("");
              setStatus("All");
              setSelected([]);
            }}
          >
            {g} {data ? `(${data.counts[g as "BNCPP" | "BOCPP"]})` : ""}
          </button>
        ))}
      </nav>
      <div className="stats">
        {[
          ["Total files", data?.stats.total],
          ["All verified", data?.stats.verified],
          ["Ready to validate", data?.stats.readyToValidate],
          ["In progress", data?.stats.progress],
          ["Not started", data?.stats.notStarted],
          ["Unavailable", data?.stats.unavailable],
        ].map(([label, n]) => (
          <div className="stat" key={label}>
            {label}

            <strong>{loading ? "—" : (n ?? "—")}</strong>
          </div>
        ))}
      </div>
      <section className="panel">
        <div className="tools">
          <input
            aria-label="Search files"
            placeholder={`Search ${group} datasheets...`}
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setPage(1);
            }}
          />
          <select
            aria-label="Status"
            value={status}
            onChange={(e) => {
              setStatus(e.target.value);
              setPage(1);
            }}
          >
            {[
              "All",
              "All verified",
              "Ready to validate",
              "In progress",
              "Not started",
              "Unavailable",
            ].map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
          <button onClick={() => setRetry((v) => v + 1)}>Refresh</button>
        </div>
        {selected.length > 0 && (
          <p>
            {selected.length} selected{" "}
            <button onClick={() => setSelected([])}>Clear selection</button> —
            bulk export reserved for next update.
          </p>
        )}
        {error ? (
          <p role="alert" className="warn">
            {error}
          </p>
        ) : loading ? (
          <p>Loading datasheets…</p>
        ) : (
          <>
            <div className="scroll">
              <table>
                <thead>
                  <tr>
                    <th>
                      <input
                        type="checkbox"
                        aria-label="Select current page"
                        checked={all}
                        onChange={(e) =>
                          setSelected((old) =>
                            e.target.checked
                              ? [
                                  ...new Set([
                                    ...old,
                                    ...rows.map((r) => r.file),
                                  ]),
                                ]
                              : old.filter(
                                  (f) => !rows.some((r) => r.file === f),
                                ),
                          )
                        }
                      />
                    </th>
                    {[
                      "File name",
                      "Extracted pages",
                      "Parameters",
                      "Verified",
                      "Progress",
                      "Status",
                      "Action",
                    ].map((h) => (
                      <th key={h}>{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => {
                    const pct = r.parameters
                      ? Math.round((r.verified / r.parameters) * 100)
                      : 0;
                    return (
                      <tr key={r.file}>
                        <td>
                          <input
                            type="checkbox"
                            aria-label={`Select ${r.file}`}
                            checked={selected.includes(r.file)}
                            onChange={(e) =>
                              setSelected((old) =>
                                e.target.checked
                                  ? [...old, r.file]
                                  : old.filter((f) => f !== r.file),
                              )
                            }
                          />
                        </td>
                        <td>
                          <a href={open(r.file)}>{r.file}</a>
                        </td>
                        <td>{r.pages || "—"}</td>
                        <td>{r.parameters}</td>
                        <td>{r.verified}</td>
                        <td>
                          {pct}%
                          <div className="track">
                            <div
                              className="fill"
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </td>
                        <td>
                          <span className="dm-status" data-status={r.status}>
                            <span className="dm-status-dot" />

                            {r.status}
                          </span>
                        </td>
                        <td>
                          <a href={open(r.file)}>Open →</a>
                        </td>
                      </tr>
                    );
                  })}
                  {!rows.length && (
                    <tr>
                      <td colSpan={8}>No matching datasheets.</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
            <div className="foot">
              <span>{data?.total ?? 0} matching files · 25 per page</span>
              <div className="tools">
                <button
                  disabled={(data?.page ?? 1) <= 1}
                  onClick={() => setPage((data?.page ?? 1) - 1)}
                >
                  Previous
                </button>
                <span>
                  {data?.page ?? 1} / {data?.totalPages ?? 1}
                </span>
                <button
                  disabled={(data?.page ?? 1) >= (data?.totalPages ?? 1)}
                  onClick={() => setPage((data?.page ?? 1) + 1)}
                >
                  Next
                </button>
              </div>
            </div>
          </>
        )}
      </section>
      {!!data?.counts.UNCLASSIFIED && (
        <details className="warn">
          <summary>
            {data.counts.UNCLASSIFIED} files outside BNCPP / BOCPP
          </summary>
          <ul>
            {data.unclassified.map((f) => (
              <li key={f}>
                <a href={open(f)}>{f}</a>
              </li>
            ))}
          </ul>
        </details>
      )}
    </main>
  );
}
