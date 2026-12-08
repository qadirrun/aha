export type ReviewRow = {
  id: string;
  File_Name: string;
  [field: string]: unknown;
};

export type ValidationIssue = {
  code: string;
  level: "error" | "warning";
  message: string;
  ids: string[];
};

// Convert unknown backend values into safe strings.
function asText(value: unknown): string {
  return typeof value === "string" ? value : "";
}

// Convert unknown backend values into string arrays.
function asTextArray(value: unknown): string[] {
  return Array.isArray(value)
    ? value.map(asText)
    : [];
}

// Normalize parameter and column names.
function normalizeHeader(value: unknown): string {
  return asText(value)
    .normalize("NFKC")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ")
    .replace(/[.]+$/, "")
    .trim();
}

// Main structural checking function.
export function validateRecords(
  rows: ReviewRow[]
): ValidationIssue[] {
  const issues: ValidationIssue[] = [];

  const keys = new Map<
    string,
    {
      ids: string[];
      label: string;
      count: number;
    }
  >();

  const add = (
    code: string,
    level: ValidationIssue["level"],
    message: string,
    ids: string[]
  ) => {
    issues.push({
      code,
      level,
      message,
      ids,
    });
  };

  for (const row of rows) {
    // Ignore removed parameters.
    if (row.Is_Deleted) continue;

    const name = asText(row.Parameter).trim();

    const headers = asTextArray(
      row.Table_Headers
    );

    const values = asTextArray(
      row.Table_Values
    );

    // 1. Missing parameter name.
    if (!normalizeHeader(name)) {
      add(
        "name",
        "error",
        "Missing parameter name",
        [row.id]
      );
    }

    // 2. Check multi-value table structure.
    if (row.Table_ID) {
      const normalized = headers.map(
        normalizeHeader
      );

      if (
        !headers.length ||
        normalized.some(h => !h) ||
        new Set(normalized).size !== headers.length
      ) {
        add(
          "headers",
          "error",
          `${name || "Unnamed row"}: empty or duplicate table headers`,
          [row.id]
        );
      }

      if (
        values.length !== headers.length ||
        (
          row.Table_Shared &&
          values.slice(1).some(v => v.trim())
        )
      ) {
        add(
          "structure",
          "error",
          `${name || "Unnamed row"}: inconsistent table value structure`,
          [row.id]
        );
      }
    }

    // 3. Prepare ordinary and multi-value entries.
    const entries = row.Table_ID
      ? row.Table_Shared
        ? [
            {
              context: "",
              value: values[0] || "",
            },
          ]
        : headers.map((context, i) => ({
            context,
            value: values[i] || "",
          }))
      : [
          {
            context: asText(row.Condition),
            value: asText(row.Value),
          },
        ];

    // 4. Detect parameters without populated values.
    const hasValue = entries.some(
      entry =>
        entry.value.trim() &&
        !/^[:\s]+$/.test(entry.value)
    );

    if (!hasValue) {
      add(
        "empty",
        "warning",
        `${name || "Unnamed row"}: no populated value`,
        [row.id]
      );
    }

    // 5. Detect potential Excel header collisions.
    for (const entry of entries) {
      if (!normalizeHeader(name)) continue;

      const label = [
        row.Section,
        name,
        entry.context,
      ]
        .map(value => asText(value).trim())
        .filter(Boolean)
        .join(" - ");

      const header = [
        row.Section,
        name,
        entry.context,
      ]
        .map(normalizeHeader)
        .filter(Boolean)
        .join(" - ");

      const key = JSON.stringify([
        row.File_Name,
        normalizeHeader(row.Tag_No),
        header,
      ]);

      const group = keys.get(key) || {
        ids: [],
        label,
        count: 0,
      };

      if (!group.ids.includes(row.id)) {
        group.ids.push(row.id);
      }

      group.count++;

      keys.set(key, group);
    }
  }

  // 6. Return duplicate header errors.
  for (const group of keys.values()) {
    if (group.count > 1) {
      add(
        "duplicate",
        "error",
        `Potential Excel header collision: ${group.label} (${group.count} values)`,
        group.ids
      );
    }
  }

  return issues;
}