"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Icon, type IconName } from "@/components/icons";
import { authClient } from "@/lib/auth-client";

const DEMO_PASSWORD = "EdumanDemo123";

const ROLES: Array<{ key: string; role: string; email: string; icon: IconName; tone: string }> = [
  { key: "owner", role: "Owner / Principal", email: "owner@eduman.local", icon: "building", tone: "from-sky-400/30 to-teal-400/20" },
  { key: "teacher", role: "Teacher / Staff", email: "teacher@eduman.local", icon: "book", tone: "from-emerald-400/30 to-lime-400/20" },
  { key: "parent", role: "Parent", email: "parent@eduman.local", icon: "baby", tone: "from-amber-400/30 to-orange-400/20" },
];

export function DemoLogin() {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function signInAs(role: (typeof ROLES)[number]) {
    if (busy) return;
    setBusy(role.key);
    setError(null);
    try {
      const { error: authError } = await authClient.signIn.email({
        email: role.email,
        password: DEMO_PASSWORD,
        rememberMe: true,
      });
      if (authError) {
        setError(authError.message ?? "Could not sign in to the demo account.");
        setBusy(null);
        return;
      }
      router.replace("/dashboard");
      router.refresh();
    } catch {
      setError("Could not sign in to the demo account.");
      setBusy(null);
    }
  }

  return (
    <section className="demo-card" aria-label="One-tap demo sign in">
      <div className="flex items-center justify-between gap-2">
        <div>
          <p className="text-sm font-semibold text-ink">Try a demo account</p>
          <p className="text-xs text-muted">One tap. No password to type.</p>
        </div>
        <span className="demo-badge">Demo</span>
      </div>
      <div className="mt-3 grid grid-cols-3 gap-2">
        {ROLES.map((role) => (
          <button
            key={role.key}
            type="button"
            onClick={() => void signInAs(role)}
            disabled={busy !== null}
            className="demo-role press"
            aria-label={`Sign in as demo ${role.role}`}
          >
            <span className={`demo-role-icon bg-gradient-to-br ${role.tone}`}>
              {busy === role.key ? (
                <span className="demo-spinner" aria-hidden="true" />
              ) : (
                <Icon name={role.icon} size={19} />
              )}
            </span>
            <span className="text-xs font-semibold leading-tight text-ink">{role.role}</span>
          </button>
        ))}
      </div>
      {error ? <p className="mt-2 text-xs font-medium text-danger">{error}</p> : null}
    </section>
  );
}
