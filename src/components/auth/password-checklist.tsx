"use client";

import { Icon } from "@/components/icons";

export type PasswordRule = { id: string; label: string; pass: boolean };

export function passwordRules(password: string): PasswordRule[] {
  return [
    { id: "length", label: "At least 8 characters", pass: password.length >= 8 },
    { id: "letter", label: "Includes a letter", pass: /[A-Za-z]/.test(password) },
    { id: "number", label: "Includes a number", pass: /\d/.test(password) },
  ];
}

export function PasswordChecklist({
  password,
  confirm,
  showMatch = false,
}: {
  password: string;
  confirm?: string;
  showMatch?: boolean;
}) {
  const rules = passwordRules(password);
  const allPass = rules.every((rule) => rule.pass);
  const match = showMatch ? password.length > 0 && password === (confirm ?? "") : true;

  return (
    <div className="password-checklist" aria-live="polite">
      <div className="password-checklist-bar" aria-hidden="true">
        <span
          className="password-checklist-fill"
          style={{
            width: `${(rules.filter((rule) => rule.pass).length / (rules.length + (showMatch ? 1 : 0))) * 100}%`,
          }}
          data-ok={allPass && match}
        />
      </div>
      <ul className="space-y-1.5">
        {rules.map((rule) => (
          <li key={rule.id} className={`password-rule ${rule.pass ? "is-pass" : ""}`}>
            <Icon name={rule.pass ? "check-circle" : "x-circle"} size={15} className="shrink-0" />
            <span>{rule.label}</span>
          </li>
        ))}
        {showMatch ? (
          <li className={`password-rule ${match ? "is-pass" : ""}`}>
            <Icon name={match ? "check-circle" : "x-circle"} size={15} className="shrink-0" />
            <span>{match ? "Passwords match" : "Passwords must match"}</span>
          </li>
        ) : null}
      </ul>
    </div>
  );
}
