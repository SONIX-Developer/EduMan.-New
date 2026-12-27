"use client";

import { useMemo, useRef, useState } from "react";
import { saveAttendance } from "@/app/actions/attendance";
import { Icon } from "@/components/icons";
import { Alert, Badge } from "@/components/ui";

type StudentRow = {
  id: string;
  uid: string;
  name: string;
  rollNo: string | null;
};

type Status = "present" | "absent" | "late" | "unmarked";

const STATUS_BUTTONS: Array<{ value: Status; label: string; short: string; className: string }> = [
  { value: "present", label: "Present", short: "P", className: "bg-accent text-white" },
  { value: "absent", label: "Absent", short: "A", className: "bg-danger text-white" },
  { value: "late", label: "Late", short: "L", className: "bg-warning text-white" },
  { value: "unmarked", label: "Unmarked", short: "–", className: "bg-muted text-white" },
];

export function AttendanceSheet({
  batchId,
  batchName,
  date,
  students,
  initialStatuses,
  defaultStatus,
  finalised,
  finalisedLabel,
  canEditFinalised,
}: {
  batchId: string;
  batchName: string;
  date: string;
  students: StudentRow[];
  initialStatuses: Record<string, Status>;
  defaultStatus: "present" | "unmarked";
  finalised: boolean;
  finalisedLabel: string | null;
  canEditFinalised: boolean;
}) {
  const [statuses, setStatuses] = useState<Record<string, Status>>(() => {
    const initial: Record<string, Status> = {};
    for (const student of students) initial[student.id] = initialStatuses[student.id] ?? defaultStatus;
    return initial;
  });
  const [query, setQuery] = useState("");
  const [editing, setEditing] = useState(false);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return students;
    return students.filter(
      (student) =>
        student.name.toLowerCase().includes(q) ||
        student.uid.toLowerCase().includes(q) ||
        (student.rollNo ?? "").toLowerCase().includes(q),
    );
  }, [query, students]);

  const tally = useMemo(() => {
    const counts = { present: 0, absent: 0, late: 0, unmarked: 0 };
    for (const student of students) counts[statuses[student.id] ?? defaultStatus] += 1;
    return counts;
  }, [defaultStatus, statuses, students]);

  const payload = JSON.stringify(
    students.map((student) => ({ studentId: student.id, status: statuses[student.id] ?? defaultStatus })),
  );

  function setStatus(studentId: string, status: Status) {
    setStatuses((current) => ({ ...current, [studentId]: status }));
  }

  function markAll(status: Status) {
    const next: Record<string, Status> = {};
    for (const student of students) next[student.id] = status;
    setStatuses(next);
  }

  function openDialog() {
    setOpen(true);
    dialogRef.current?.showModal();
  }

  return (
    <div className="space-y-4">
      {finalised ? (
        <Alert tone="success" title="Register finalised">
          {finalisedLabel ? `Finalised ${finalisedLabel}. ` : ""}
          Parent views now show these records. Any later change needs a reason and is audited.
        </Alert>
      ) : (
        <Alert tone="info" title="Draft in progress">
          Nothing is visible to parents until you review and finalise the register.
        </Alert>
      )}

      <div className="card overflow-hidden">
        <div className="flex flex-col gap-3 border-b border-line p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone="success">P {tally.present}</Badge>
            <Badge tone="danger">A {tally.absent}</Badge>
            <Badge tone="warning">L {tally.late}</Badge>
            {tally.unmarked > 0 ? <Badge tone="neutral">U {tally.unmarked}</Badge> : null}
            <span className="text-xs text-muted">{students.length} students</span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Icon name="search" size={15} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-muted" />
              <input
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Find a student"
                aria-label="Find a student"
                className="input min-h-8 w-44 py-1 pl-8 text-xs"
              />
            </div>
            {!finalised ? (
              <>
                <button type="button" onClick={() => markAll("present")} className="btn-secondary btn-sm">
                  All present
                </button>
                <button type="button" onClick={() => markAll("absent")} className="btn-secondary btn-sm">
                  All absent
                </button>
                <button type="button" onClick={() => markAll("unmarked")} className="btn-secondary btn-sm">
                  Clear all
                </button>
              </>
            ) : null}
          </div>
        </div>

        <ul className="divide-y divide-line">
          {filtered.length === 0 ? (
            <li className="px-4 py-8 text-center text-sm text-muted">No student matches that search.</li>
          ) : (
            filtered.map((student) => (
              <li key={student.id} className="flex items-center gap-3 px-3 py-2.5 sm:px-4">
                <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-primary-soft text-xs font-bold text-primary-deep">
                  {student.name
                    .split(" ")
                    .map((part) => part[0])
                    .join("")
                    .slice(0, 2)}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-ink">{student.name}</p>
                  <p className="font-mono text-[0.6875rem] text-muted">
                    {student.uid}
                    {student.rollNo ? ` · Roll ${student.rollNo}` : ""}
                  </p>
                </div>
                <div className="flex gap-1" role="group" aria-label={`Attendance for ${student.name}`}>
                  {STATUS_BUTTONS.map((button) => {
                    const active = (statuses[student.id] ?? defaultStatus) === button.value;
                    return (
                      <button
                        key={button.value}
                        type="button"
                        disabled={finalised && !editing}
                        onClick={() => setStatus(student.id, button.value)}
                        aria-pressed={active}
                        aria-label={`${button.label} for ${student.name}`}
                        className={`h-9 w-9 rounded border text-xs font-bold transition-colors disabled:opacity-60 ${
                          active
                            ? `${button.className} border-transparent`
                            : "border-line bg-surface text-muted hover:bg-surface-2"
                        }`}
                      >
                        {button.short}
                      </button>
                    );
                  })}
                </div>
              </li>
            ))
          )}
        </ul>

        {!finalised ? (
          <div className="sticky bottom-16 z-20 flex flex-col gap-2 border-t border-line bg-surface p-3 sm:flex-row sm:items-center sm:justify-between lg:bottom-0">
            <form action={saveAttendance}>
              <input type="hidden" name="batchId" value={batchId} />
              <input type="hidden" name="date" value={date} />
              <input type="hidden" name="intent" value="draft" />
              <input type="hidden" name="statuses" value={payload} />
              <button type="submit" className="btn-secondary w-full sm:w-auto">
                Save draft
              </button>
            </form>
            <div className="flex flex-col items-stretch gap-1 sm:items-end">
              <button
                type="button"
                onClick={openDialog}
                className="btn-primary w-full sm:w-auto"
                disabled={tally.unmarked > 0}
              >
                <Icon name="check" size={17} /> Review & finalise
              </button>
              {tally.unmarked > 0 ? (
                <span className="text-[0.6875rem] text-muted">Mark all {tally.unmarked} remaining student(s) first.</span>
              ) : null}
            </div>
          </div>
        ) : null}
      </div>

      <dialog
        ref={dialogRef}
        onClose={() => setOpen(false)}
        className="w-[calc(100%-2rem)] max-w-md rounded-lg border border-line bg-surface p-0 text-ink backdrop:bg-black/40"
      >
        {open ? (
          <div>
            <div className="flex items-center justify-between border-b border-line px-4 py-3">
              <h2 className="text-sm font-semibold">Finalise {batchName}?</h2>
              <button type="button" onClick={() => dialogRef.current?.close()} className="btn-ghost min-h-8 px-2" aria-label="Close">
                <Icon name="close" size={18} />
              </button>
            </div>
            <div className="space-y-3 p-4 text-sm">
              <p className="text-muted">
                Check the register before locking it. After finalisation, changes need a reason and are
                recorded in the audit log.
              </p>
              <div className="flex gap-2">
                <Badge tone="success">Present {tally.present}</Badge>
                <Badge tone="danger">Absent {tally.absent}</Badge>
                <Badge tone="warning">Late {tally.late}</Badge>
                {tally.unmarked > 0 ? <Badge tone="neutral">Unmarked {tally.unmarked}</Badge> : null}
              </div>
            </div>
            <form action={saveAttendance} className="flex justify-end gap-2 border-t border-line px-4 py-3">
              <input type="hidden" name="batchId" value={batchId} />
              <input type="hidden" name="date" value={date} />
              <input type="hidden" name="intent" value="finalise" />
              <input type="hidden" name="statuses" value={payload} />
              <button type="button" onClick={() => dialogRef.current?.close()} className="btn-secondary">
                Keep editing
              </button>
              <button type="submit" className="btn-primary">
                Confirm & finalise
              </button>
            </form>
          </div>
        ) : null}
      </dialog>

      {finalised && canEditFinalised ? (
        <div className="card card-pad">
          <h2 className="text-sm font-semibold text-ink">Change a finalised register</h2>
          <p className="mt-1 text-xs text-muted">
            Use this only to correct a mistake. The reason is stored with every changed student.
          </p>
          <form
            action={saveAttendance}
            onSubmit={(event) => {
              if (!editing) {
                event.preventDefault();
                setEditing(true);
              }
            }}
            className="mt-3 space-y-3"
          >
            <input type="hidden" name="batchId" value={batchId} />
            <input type="hidden" name="date" value={date} />
            <input type="hidden" name="intent" value="edit" />
            <input type="hidden" name="statuses" value={payload} />
            {editing ? (
              <>
                <div>
                  <label htmlFor="edit-reason" className="label">
                    Reason for the change <span className="text-danger">*</span>
                  </label>
                  <input
                    id="edit-reason"
                    name="reason"
                    required
                    minLength={3}
                    maxLength={300}
                    className="input"
                    placeholder="For example: corrected a wrongly marked student"
                  />
                </div>
                <div className="flex gap-2">
                  <button type="submit" className="btn-danger">
                    Save corrected attendance
                  </button>
                  <button type="button" className="btn-secondary" onClick={() => setEditing(false)}>
                    Cancel
                  </button>
                </div>
              </>
            ) : (
              <button type="submit" className="btn-secondary">
                <Icon name="edit" size={16} /> Edit finalised register
              </button>
            )}
          </form>
        </div>
      ) : null}
    </div>
  );
}
