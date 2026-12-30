import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";
import { Icon, type IconName } from "./icons";

export function PageHeader({
  title,
  description,
  actions,
}: {
  title: string;
  description?: string;
  actions?: ReactNode;
  eyebrow?: string;
}) {
  return (
    <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        <h1 className="font-display text-[1.75rem] leading-[1.1] text-ink sm:text-[2.125rem]">{title}</h1>
        {description ? <p className="mt-1.5 max-w-xl text-sm leading-relaxed text-muted">{description}</p> : null}
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
    </div>
  );
}

export function Card({
  children,
  className = "",
  id,
  as: Tag = "section",
}: {
  children: ReactNode;
  className?: string;
  id?: string;
  as?: "section" | "div" | "article";
}) {
  return (
    <Tag id={id} className={`card ${className}`}>
      {children}
    </Tag>
  );
}

export function CardHeader({
  title,
  description,
  action,
  icon,
}: {
  title: string;
  description?: string;
  action?: ReactNode;
  icon?: IconName;
}) {
  return (
    <div className="flex items-start justify-between gap-3 px-4 pb-2 pt-4 sm:px-5 sm:pt-5">
      <div className="flex min-w-0 items-start gap-2.5">
        {icon ? <Icon name={icon} size={17} className="mt-0.5 shrink-0 text-primary" /> : null}
        <div className="min-w-0">
          <h2 className="text-sm font-semibold text-ink">{title}</h2>
          {description ? <p className="mt-0.5 text-xs leading-relaxed text-muted">{description}</p> : null}
        </div>
      </div>
      {action}
    </div>
  );
}

export function StatCard({
  label,
  value,
  hint,
  icon,
  tone = "primary",
}: {
  label: string;
  value: string;
  hint?: string;
  icon?: IconName;
  tone?: "primary" | "success" | "danger" | "neutral";
}) {
  const tones = {
    primary: "text-primary",
    success: "text-accent",
    danger: "text-danger",
    neutral: "text-muted",
  };
  return (
    <div className="card card-pad">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-medium text-muted">{label}</p>
          <p className="mt-2.5 truncate text-[1.75rem] font-bold leading-none tracking-tight text-ink [font-variant-numeric:tabular-nums]">
            {value}
          </p>
          {hint ? <p className="mt-2 text-xs text-muted">{hint}</p> : null}
        </div>
        {icon ? <Icon name={icon} size={18} className={`mt-0.5 shrink-0 ${tones[tone]}`} /> : null}
      </div>
    </div>
  );
}

export function EmptyState({
  icon = "file",
  title,
  description,
  action,
}: {
  icon?: IconName;
  title: string;
  description?: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center px-6 py-10 text-center">
      <span className="grid h-11 w-11 place-items-center rounded-full bg-surface-2/70 text-muted">
        <Icon name={icon} />
      </span>
      <h3 className="mt-3 text-sm font-semibold text-ink">{title}</h3>
      {description ? <p className="mt-1 max-w-sm text-sm leading-relaxed text-muted">{description}</p> : null}
      {action ? <div className="mt-4">{action}</div> : null}
    </div>
  );
}

export function Alert({
  tone = "info",
  title,
  children,
}: {
  tone?: "info" | "success" | "error" | "warning";
  title?: string;
  children?: ReactNode;
}) {
  const styles = {
    info: "bg-primary-soft/50 text-primary-deep",
    success: "bg-accent-soft/55 text-accent",
    error: "bg-red-50 text-danger dark:bg-red-950/40",
    warning: "bg-amber-50 text-warning dark:bg-amber-950/40",
  };
  const icons: Record<string, IconName> = {
    info: "alert",
    success: "check-circle",
    error: "x-circle",
    warning: "alert",
  };
  return (
    <div role="status" className={`flex gap-2.5 rounded-2xl p-3 text-sm ${styles[tone]}`}>
      <Icon name={icons[tone]} size={18} className="mt-0.5 shrink-0" />
      <div>
        {title ? <p className="font-semibold">{title}</p> : null}
        {children ? <div className="[&_p]:mt-1">{children}</div> : null}
      </div>
    </div>
  );
}

export function Badge({
  children,
  tone = "neutral",
}: {
  children: ReactNode;
  tone?: "neutral" | "primary" | "success" | "danger" | "warning";
}) {
  const classes = {
    neutral: "badge-neutral",
    primary: "badge-primary",
    success: "badge-success",
    danger: "badge-danger",
    warning: "badge-warning",
  };
  return <span className={classes[tone]}>{children}</span>;
}

export function Field({
  label,
  htmlFor,
  hint,
  error,
  children,
  required,
}: {
  label: string;
  htmlFor?: string;
  hint?: string;
  error?: string;
  children: ReactNode;
  required?: boolean;
}) {
  return (
    <div>
      <label className="label" htmlFor={htmlFor}>
        {label}
        {required ? <span className="ml-0.5 text-danger">*</span> : null}
      </label>
      {children}
      {hint && !error ? <p className="hint">{hint}</p> : null}
      {error ? <p className="mt-1 text-xs font-medium text-danger">{error}</p> : null}
    </div>
  );
}

export function Avatar({
  first,
  last,
  src,
  size = "md",
}: {
  first: string;
  last?: string | null;
  src?: string | null;
  size?: "sm" | "md" | "lg" | "xl";
}) {
  const classes = {
    sm: "h-8 w-8 text-xs",
    md: "h-10 w-10 text-sm",
    lg: "h-14 w-14 text-lg",
    xl: "h-20 w-20 text-2xl",
  };
  const pixels = { sm: 32, md: 40, lg: 56, xl: 80 };
  return (
    <span
      className={`relative grid shrink-0 place-items-center overflow-hidden rounded-full bg-primary-soft font-semibold text-primary-deep ${classes[size]}`}
      aria-hidden="true"
    >
      {src ? (
        <Image
          src={src}
          alt=""
          width={pixels[size]}
          height={pixels[size]}
          className="h-full w-full object-cover"
          unoptimized
        />
      ) : (
        `${first.charAt(0)}${last?.charAt(0) ?? ""}`.toUpperCase()
      )}
    </span>
  );
}

export function LinkButton({
  href,
  children,
  variant = "primary",
  className = "",
}: {
  href: string;
  children: ReactNode;
  variant?: "primary" | "secondary" | "ghost";
  className?: string;
}) {
  const variants = {
    primary: "btn-primary",
    secondary: "btn-secondary",
    ghost: "btn-ghost",
  };
  return (
    <Link href={href} className={`${variants[variant]} ${className}`}>
      {children}
    </Link>
  );
}

export function SectionEmpty({ children }: { children: ReactNode }) {
  return <p className="px-4 py-8 text-center text-sm text-muted">{children}</p>;
}
