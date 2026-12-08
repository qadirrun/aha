import { NextRequest, NextResponse } from "next/server";
import { validateRecords } from "../../../lib/review-check";
import {
  read,
  save,
  docKey,
  missing,
  updateSummary,
  cloudStorage,
  summarize,
  type Status,
} from "../../../lib/storage";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
type Row = {
  id: string;
  File_Name: string;
  Page_No?: unknown;
  Is_Deleted?: unknown;
  Is_Manual?: unknown;
  Verification_Status?: unknown;
  Document_Review_Status?: Status;
  [field: string]: unknown;
};

function getReviewStatus(rows: Row[]): Status {
  const storedStatus = rows[0]?.Document_Review_Status;

  if (
    storedStatus === "Not started" ||
    storedStatus === "In progress" ||
    storedStatus === "Ready to validate" ||
    storedStatus === "All verified"
  ) {
    return storedStatus;
  }

  return summarize("", rows, null).status;
}
function reviewContent(rows: Row[]): string {
  return JSON.stringify(
    rows.map((r) => ({
      id: r.id,
      Parameter: r.Parameter ?? "",
      Value: r.Value ?? "",
      Unit: r.Unit ?? "",
      Section: r.Section ?? "",
      Condition: r.Condition ?? "",
      Table_ID: r.Table_ID ?? null,
      Table_Title: r.Table_Title ?? "",
      Table_Headers: r.Table_Headers ?? [],
      Table_Values: r.Table_Values ?? [],
      Table_Shared: r.Table_Shared === true,
      Is_Deleted: r.Is_Deleted === true,
    })),
  );
}

async function catalog(): Promise<string[]> {
  try {
    return JSON.parse((await read("data/documents/index.json")).text);
  } catch (e) {
    if (!missing(e) || cloudStorage()) throw e;
    const sample: Row[] = JSON.parse((await read("data/parameters.json")).text);
    return [...new Set(sample.map((r) => r.File_Name))].sort();
  }
}
async function rowsFor(file: string): Promise<Row[]> {
  try {
    return (await read(docKey(file))).text
      .split("\n")
      .filter(Boolean)
      .map((s) => JSON.parse(s));
  } catch (e) {
    if (!missing(e) || cloudStorage()) throw e;
    const sample: Row[] = JSON.parse((await read("data/parameters.json")).text);
    return sample.filter((r) => r.File_Name === file);
  }
}
export async function GET(req: NextRequest) {
  try {
    const files = await catalog();

    const file = req.nextUrl.searchParams.get("file") || files[0];

    if (file && !files.includes(file)) {
      return NextResponse.json({ error: "Unknown document" }, { status: 404 });
    }

    const rows = file ? await rowsFor(file) : [];

    return NextResponse.json({
      files,
      rows,
      status: getReviewStatus(rows),
    });
  } catch (e) {
    return NextResponse.json({ error: String(e) }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const {
      file,
      rows,
      action = "save",
      acknowledgeWarnings = false,
    } = (await req.json()) as {
      file: string;
      rows: Row[];
      action?: "save" | "check" | "validate";
      acknowledgeWarnings?: boolean;
    };

    if (!["save", "check", "validate"].includes(action)) {
      return NextResponse.json(
        { error: "Invalid review action" },
        { status: 400 },
      );
    }
    if (
      !file ||
      !(await catalog()).includes(file) ||
      !Array.isArray(rows) ||
      rows.length > 100000 ||
      rows.some((r) => r.File_Name !== file)
    )
      return NextResponse.json({ error: "Invalid payload" }, { status: 400 });
    const original = await rowsFor(file);
    const changes = new Map(rows.map((r) => [r.id, r]));
    if (
      changes.size !== rows.length ||
      rows.some((r) => typeof r.id !== "string" || !r.id) ||
      original.some((r) => !changes.has(r.id))
    )
      return NextResponse.json(
        { error: "Unexpected row IDs" },
        { status: 400 },
      );
    const byId = new Map(original.map((r) => [r.id, r]));
    const editable = [
      "Parameter",
      "Value",
      "Unit",
      "Section",
      "Condition",
      "Verification_Status",
    ];
    if (
      rows.some(
        (r) =>
          !byId.has(r.id) &&
          (r.Is_Manual !== true ||
            !Number.isInteger(r.Page_No) ||
            Number(r.Page_No) < 1),
      )
    )
      return NextResponse.json(
        { error: "Invalid manual row" },
        { status: 400 },
      );
    if (
      rows.some(
        (r) =>
          r.Table_ID !== undefined &&
          (typeof r.Table_ID !== "string" ||
            !Array.isArray(r.Table_Headers) ||
            r.Table_Headers.length < 2 ||
            r.Table_Headers.length > 30 ||
            r.Table_Headers.some((h) => typeof h !== "string" || !h.trim()) ||
            new Set(r.Table_Headers.map((h) => h.trim().toLowerCase())).size !==
              r.Table_Headers.length ||
            !Array.isArray(r.Table_Values) ||
            r.Table_Values.length !== r.Table_Headers.length ||
            r.Table_Values.some((v) => typeof v !== "string") ||
            typeof r.Table_Shared !== "boolean" ||
            (r.Table_Shared && r.Table_Values.slice(1).some((v) => v.trim()))),
      )
    )
      return NextResponse.json(
        { error: "Invalid table structure" },
        { status: 400 },
      );
    const merged = rows.map((change) => {
      const prior = byId.get(change.id);
      const next: Row = prior
        ? { ...prior }
        : {
            id: change.id,
            File_Name: file,
            Page_No: change.Page_No,
            Tag_No: typeof change.Tag_No === "string" ? change.Tag_No : "",
            Raw_Value: "",
            Parameter_BBox: null,
            Value_BBox: null,
            Source_Row: 0,
            Review_Flag: "Manual entry",
            Is_Manual: true,
          };
      for (const field of editable)
        if (typeof change[field] === "string") next[field] = change[field];
      next.Is_Deleted = change.Is_Deleted === true;
      if (change.Table_ID) {
        if (prior && !prior.Table_ID && !prior.Pre_Table_Extraction)
          next.Pre_Table_Extraction = {
            Parameter: prior.Parameter,
            Value: prior.Value,
            Unit: prior.Unit,
            Condition: prior.Condition,
            Section: prior.Section,
          };
        for (const field of [
          "Table_ID",
          "Table_Title",
          "Table_Headers",
          "Table_Values",
          "Table_Shared",
        ])
          next[field] = change[field];
      } else if (prior?.Table_ID) {
        for (const field of [
          "Table_ID",
          "Table_Title",
          "Table_Headers",
          "Table_Values",
          "Table_Shared",
        ])
          delete next[field];
        next.Value_BBox = null;
      }
      return next;
    });
    // ==========================================
    // Document review workflow
    // ==========================================

    const previousStatus = getReviewStatus(original);

    const contentChanged = reviewContent(original) !== reviewContent(merged);

    const activeRows = merged.filter((r) => !r.Is_Deleted);

    let reviewStatus: Status = previousStatus;

    // Run structural checks for review actions.
    const issues =
      action === "check" || action === "validate"
        ? validateRecords(activeRows)
        : [];

    const errors = issues.filter((issue) => issue.level === "error");

    const warnings = issues.filter((issue) => issue.level === "warning");

    // ==========================================
    // ACTION: SAVE
    // ==========================================

    if (action === "save") {
      if (contentChanged) {
        reviewStatus = "In progress";
      }

      // Keep row verification consistent with
      // the saved document-level approval status.
      for (const row of activeRows) {
        row.Verification_Status =
          reviewStatus === "All verified" ? "Verified" : "Pending";
      }
    }

    // ==========================================
    // ACTION: CHECK
    // ==========================================

    if (action === "check") {
      if (!activeRows.length) {
        return NextResponse.json(
          { error: "No active parameters to check" },
          { status: 400 },
        );
      }

      if (errors.length > 0) {
        return NextResponse.json(
          {
            error: "Structural errors found",
            issues,
            errors: errors.length,
            warnings: warnings.length,
          },
          { status: 422 },
        );
      }

      if (warnings.length > 0 && acknowledgeWarnings !== true) {
        return NextResponse.json(
          {
            error: "Warnings require acknowledgement",
            issues,
            errors: errors.length,
            warnings: warnings.length,
          },
          { status: 409 },
        );
      }

      reviewStatus =
        previousStatus === "All verified" && !contentChanged
          ? "All verified"
          : "Ready to validate";

      if (reviewStatus === "Ready to validate") {
        for (const row of activeRows) {
          row.Verification_Status = "Pending";
        }
      }
    }

    // ==========================================
    // ACTION: VALIDATE
    // ==========================================

    if (action === "validate") {
      if (!activeRows.length) {
        return NextResponse.json(
          { error: "No active parameters to validate" },
          { status: 400 },
        );
      }

      if (previousStatus !== "Ready to validate" || contentChanged) {
        return NextResponse.json(
          {
            error: "Run Check again before validating",
          },
          { status: 409 },
        );
      }

      if (errors.length > 0) {
        return NextResponse.json(
          {
            error: "Resolve structural errors first",
            issues,
          },
          { status: 422 },
        );
      }

      for (const row of activeRows) {
        row.Verification_Status = "Verified";
      }

      reviewStatus = "All verified";
    }

    // ==========================================
    // Store document-level review status
    // ==========================================

    for (const row of merged) {
      delete row.Document_Review_Status;
    }

    if (merged.length > 0) {
      merged[0].Document_Review_Status = reviewStatus;
    }
    if (cloudStorage()) await read("data/documents/summaries.json");
    await save(
      docKey(file),
      merged.map((r) => JSON.stringify(r)).join("\n") +
        (merged.length ? "\n" : ""),
    );
    await updateSummary(file, merged, reviewStatus);

    return NextResponse.json({
      ok: true,
      status: reviewStatus,
      rows: merged,
      issues,
      errors: errors.length,
      warnings: warnings.length,
    });
  } catch (e) {
    return NextResponse.json({ error: String(e) }, { status: 500 });
  }
}
