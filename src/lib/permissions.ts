import type { Membership } from "./db/schema";

export type Role = "owner" | "teacher" | "parent";

export type PermissionHolder = Pick<Membership, "role" | "canManageAdmissions" | "canRecordFees">;

export const ROLE_LABELS: Record<Role, string> = {
  owner: "Owner / Principal",
  teacher: "Teacher / Staff",
  parent: "Parent",
};

export function isOwner(holder: PermissionHolder): boolean {
  return holder.role === "owner";
}

export function isTeacher(holder: PermissionHolder): boolean {
  return holder.role === "teacher";
}

export function isParent(holder: PermissionHolder): boolean {
  return holder.role === "parent";
}

export function canManageStudents(holder: PermissionHolder): boolean {
  return holder.role === "owner" || (holder.role === "teacher" && holder.canManageAdmissions);
}

export function canManageStaff(holder: PermissionHolder): boolean {
  return holder.role === "owner";
}

export function canManageAcademics(holder: PermissionHolder): boolean {
  return holder.role === "owner";
}

export function canRecordFees(holder: PermissionHolder): boolean {
  return holder.role === "owner" || (holder.role === "teacher" && holder.canRecordFees);
}

export function canMarkAttendance(holder: PermissionHolder): boolean {
  return holder.role === "owner" || holder.role === "teacher";
}

export function canPostContent(holder: PermissionHolder): boolean {
  return holder.role === "owner" || holder.role === "teacher";
}

export function canEnterMarks(holder: PermissionHolder): boolean {
  return holder.role === "owner" || holder.role === "teacher";
}

export function canManageCirculars(holder: PermissionHolder): boolean {
  return holder.role === "owner" || holder.role === "teacher";
}

export function canViewAudit(holder: PermissionHolder): boolean {
  return holder.role === "owner";
}

export function canManageLinks(holder: PermissionHolder): boolean {
  return holder.role === "owner";
}

export function assertPermission(allowed: boolean, message = "You are not allowed to do this.") {
  if (!allowed) {
    throw new Error(message);
  }
}
