import type { IconName } from "@/components/icons";
import type { Role } from "./permissions";

export type NavItem = { href: string; label: string; icon: IconName };

const dashboard: NavItem = { href: "/dashboard", label: "Overview", icon: "dashboard" };
const lectures: NavItem = { href: "/timetable", label: "Lectures", icon: "calendar" };
const work: NavItem = { href: "/homework", label: "Work", icon: "book" };
const institute: NavItem = { href: "/institute", label: "Institute", icon: "building" };
const students: NavItem = { href: "/students", label: "Students", icon: "users" };
const staff: NavItem = { href: "/staff", label: "Staff", icon: "user" };
const batches: NavItem = { href: "/batches", label: "Batches", icon: "layers" };
const attendance: NavItem = { href: "/attendance", label: "Attendance", icon: "clipboard" };
const fees: NavItem = { href: "/fees", label: "Fees", icon: "wallet" };
const timetable: NavItem = { href: "/timetable", label: "Timetable", icon: "calendar" };
const homework: NavItem = { href: "/homework", label: "Homework", icon: "book" };
const exams: NavItem = { href: "/exams", label: "Exams", icon: "chart" };
const circulars: NavItem = { href: "/circulars", label: "Circulars", icon: "megaphone" };
const queries: NavItem = { href: "/queries", label: "Queries", icon: "message" };
const reports: NavItem = { href: "/reports", label: "Reports", icon: "download" };
const audit: NavItem = { href: "/audit", label: "Audit", icon: "shield" };
const settings: NavItem = { href: "/settings", label: "Settings", icon: "settings" };
const children: NavItem = { href: "/children", label: "Child profile", icon: "baby" };

export const NAV_BY_ROLE: Record<Role, NavItem[]> = {
  owner: [
    dashboard,
    institute,
    students,
    staff,
    batches,
    attendance,
    fees,
    timetable,
    homework,
    exams,
    circulars,
    queries,
    reports,
    audit,
    settings,
  ],
  teacher: [
    dashboard,
    attendance,
    batches,
    students,
    homework,
    exams,
    timetable,
    circulars,
    queries,
    settings,
  ],
  parent: [dashboard, attendance, timetable, homework, exams, fees, circulars, queries, children, settings],
};

export const PRIMARY_BY_ROLE: Record<Role, NavItem[]> = {
  owner: [dashboard, institute, staff, fees],
  teacher: [dashboard, lectures, attendance, work, fees],
  parent: [dashboard, attendance, timetable, homework],
};

export function navForRole(role: Role): NavItem[] {
  return NAV_BY_ROLE[role];
}

export function primaryForRole(role: Role): NavItem[] {
  return PRIMARY_BY_ROLE[role];
}
