"use client";

import { useMemo, useState } from "react";
import { importStudents } from "@/app/actions/students";
import { Icon } from "@/components/icons";
import { Alert, Badge } from "@/components/ui";

type BatchOption = { id: string; name: string };

type ParsedRow = {
  line: number;
  firstName: string;
  lastName: string;
  admissionNo: string;
  rollNo: string;
  dateOfBirth: string;
  gender: string;
  guardianPhone: string;
  guardianEmail: string;
  batchName: string;
  batchId: string;
  errors: string[];
};

const HEADERS = [
  "firstName",
  "lastName",
  "admissionNo",
  "rollNo",
  "dateOfBirth",
  "gender",
  "guardianPhone",
  "guardianEmail",
  "batch",
];

function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;

  for (let i = 0; i < text.length; i += 1) {
    const char = text[i];
    if (quoted) {
      if (char === '"' && text[i + 1] === '"') {
        field += '"';
        i += 1;
      } else if (char === '"') {
        quoted = false;
      } else {
        field += char;
      }
    } else if (char === '"') {
      quoted = true;
    } else if (char === ",") {
      row.push(field.trim());
      field = "";
    } else if (char === "\n") {
      row.push(field.trim());
      rows.push(row);
      row = [];
      field = "";
    } else if (char !== "\r") {
      field += char;
    }
  }
  if (field.length > 0 || row.length > 0) {
    row.push(field.trim());
    rows.push(row);
  }
  return rows.filter((item) => item.some((value) => value.length > 0));
}

export function CsvImport({ batches }: { batches: BatchOption[] }) {
  const [text, setText] = useState("");
  const [parsed, setParsed] = useState<ParsedRow[] | null>(null);

  const batchByName = useMemo(() => {
    const map = new Map<string, string>();
    for (const batch of batches) map.set(batch.name.toLowerCase(), batch.id);
    return map;
  }, [batches]);

  const errorCount = parsed?.filter((row) => row.errors.length > 0).length ?? 0;

  function validate() {
    const rows = parseCsv(text);
    if (rows.length < 2) {
      setParsed([]);
      return;
    }
    const header = rows[0].map((value) => value.trim());
    const index: Record<string, number> = {};
    header.forEach((name, position) => {
      index[name] = position;
    });

    const result: ParsedRow[] = [];
    for (let i = 1; i < rows.length; i += 1) {
      const row = rows[i];
      const get = (name: string) => (index[name] === undefined ? "" : row[index[name]] ?? "");
      const errors: string[] = [];
      const firstName = get("firstName");
      const lastName = get("lastName");
      const guardianEmail = get("guardianEmail");
      const batchName = get("batch");
      const batchId = batchName ? batchByName.get(batchName.toLowerCase()) ?? "" : "";

      if (!firstName) errors.push("First name missing");
      if (!lastName) errors.push("Last name missing");
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(guardianEmail)) errors.push("Guardian email invalid");
      if (batchName && !batchId) errors.push(`Unknown batch "${batchName}"`);
      const dob = get("dateOfBirth");
      if (dob && !/^\d{4}-\d{2}-\d{2}$/.test(dob)) errors.push("DOB must be YYYY-MM-DD");

      result.push({
        line: i + 1,
        firstName,
        lastName,
        admissionNo: get("admissionNo"),
        rollNo: get("rollNo"),
        dateOfBirth: dob,
        gender: get("gender").toLowerCase(),
        guardianPhone: get("guardianPhone"),
        guardianEmail,
        batchName,
        batchId,
        errors,
      });
    }
    setParsed(result);
  }

  const payload = JSON.stringify(
    (parsed ?? [])
      .filter((row) => row.errors.length === 0)
      .map((row) => ({
        firstName: row.firstName,
        lastName: row.lastName,
        admissionNo: row.admissionNo,
        rollNo: row.rollNo,
        dateOfBirth: row.dateOfBirth,
        gender: ["male", "female", "other"].includes(row.gender) ? row.gender : "",
        guardianPhone: row.guardianPhone,
        guardianEmail: row.guardianEmail,
        batchId: row.batchId,
      })),
  );

  function downloadTemplate() {
    const csv = `${HEADERS.join(",")}\nAarav,Sharma,ADM-1001,1,2014-06-12,male,9876543210,parent@example.com,${batches[0]?.name ?? "Class 5 A"}\n`;
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "eduman-students-template.csv";
    link.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="space-y-5">
      <div className="card card-pad">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-sm font-semibold text-ink">Paste CSV data</h2>
            <p className="mt-0.5 text-xs text-muted">
              First row must be the header. Use synthetic data only. Maximum 300 rows.
            </p>
          </div>
          <button type="button" onClick={downloadTemplate} className="btn-secondary btn-sm">
            <Icon name="download" size={14} /> Download template
          </button>
        </div>
        <label htmlFor="csv-text" className="sr-only">
          CSV data
        </label>
        <textarea
          id="csv-text"
          value={text}
          onChange={(event) => {
            setText(event.target.value);
            setParsed(null);
          }}
          rows={8}
          className="input mt-3 font-mono text-xs"
          placeholder={`${HEADERS.join(",")}\nAarav,Sharma,ADM-1001,1,2014-06-12,male,9876543210,parent@example.com,Class 5 A`}
        />
        <div className="mt-3 flex items-center gap-2">
          <button type="button" onClick={validate} className="btn-primary btn-sm" disabled={!text.trim()}>
            Validate rows
          </button>
          {parsed ? (
            <span className="text-xs text-muted">
              {parsed.length} row{parsed.length === 1 ? "" : "s"} · {errorCount} with errors
            </span>
          ) : null}
        </div>
      </div>

      {parsed ? (
        parsed.length === 0 ? (
          <Alert tone="error">Could not read any rows. Check the header and try again.</Alert>
        ) : (
          <div className="card overflow-hidden">
            <div className="flex items-center justify-between border-b border-line px-4 py-3">
              <h2 className="text-sm font-semibold text-ink">Preview</h2>
              {errorCount > 0 ? (
                <Badge tone="danger">{errorCount} need fixes</Badge>
              ) : (
                <Badge tone="success">Ready to import</Badge>
              )}
            </div>
            <div className="table-wrap max-h-80 overflow-y-auto rounded-none border-0">
              <table className="table min-w-[720px]">
                <thead>
                  <tr>
                    <th>Line</th>
                    <th>Student</th>
                    <th>Admission</th>
                    <th>Guardian email</th>
                    <th>Batch</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {parsed.map((row) => (
                    <tr key={row.line}>
                      <td className="font-mono text-xs text-muted">{row.line}</td>
                      <td className="font-medium">
                        {row.firstName} {row.lastName}
                      </td>
                      <td>{row.admissionNo || "—"}</td>
                      <td className="text-xs">{row.guardianEmail}</td>
                      <td>{row.batchName || "—"}</td>
                      <td>
                        {row.errors.length === 0 ? (
                          <Badge tone="success">Valid</Badge>
                        ) : (
                          <span className="text-xs font-medium text-danger">{row.errors[0]}</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <form action={importStudents} className="border-t border-line p-4">
              <input type="hidden" name="rows" value={payload} />
              <button type="submit" className="btn-primary" disabled={errorCount > 0 || parsed.length === 0}>
                Import {parsed.length - errorCount} student{parsed.length - errorCount === 1 ? "" : "s"}
              </button>
            </form>
          </div>
        )
      ) : null}
    </div>
  );
}
