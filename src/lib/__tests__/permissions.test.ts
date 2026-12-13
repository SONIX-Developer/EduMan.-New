import { describe, expect, it } from "vitest";
import {
  canEnterMarks,
  canManageStudents,
  canManageLinks,
  canManageStaff,
  canMarkAttendance,
  canRecordFees,
  canViewAudit,
} from "../permissions";

const owner = { role: "owner" as const, canManageAdmissions: false, canRecordFees: false };
const teacher = { role: "teacher" as const, canManageAdmissions: false, canRecordFees: false };
const trustedTeacher = { role: "teacher" as const, canManageAdmissions: true, canRecordFees: true };
const parent = { role: "parent" as const, canManageAdmissions: false, canRecordFees: false };

describe("permissions", () => {
  it("gives the owner every staff permission", () => {
    expect(canManageStudents(owner)).toBe(true);
    expect(canRecordFees(owner)).toBe(true);
    expect(canManageStaff(owner)).toBe(true);
    expect(canManageLinks(owner)).toBe(true);
    expect(canViewAudit(owner)).toBe(true);
  });

  it("gives teachers delegate-only permissions", () => {
    expect(canManageStudents(teacher)).toBe(false);
    expect(canRecordFees(teacher)).toBe(false);
    expect(canManageStudents(trustedTeacher)).toBe(true);
    expect(canRecordFees(trustedTeacher)).toBe(true);
    expect(canManageStaff(trustedTeacher)).toBe(false);
    expect(canViewAudit(trustedTeacher)).toBe(false);
  });

  it("does not allow parents into staff-only actions", () => {
    expect(canMarkAttendance(parent)).toBe(false);
    expect(canEnterMarks(parent)).toBe(false);
    expect(canManageLinks(parent)).toBe(false);
    expect(canManageStaff(parent)).toBe(false);
  });
});
