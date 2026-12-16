"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import {
  removeOrganisationLogo,
  removeProfilePhoto,
  updateOrganisationLogo,
  updateProfileName,
  updateProfilePhoto,
  type ActionResult,
} from "@/app/actions/profile";
import { PasswordChecklist, passwordRules } from "@/components/auth/password-checklist";
import { Icon } from "@/components/icons";
import { Avatar } from "@/components/ui";
import { authClient } from "@/lib/auth-client";

type ProfileMenuProps = {
  user: { name: string; email: string; image: string | null };
  roleLabel: string;
  organisation: { name: string; code: string; logoKey: string | null };
  isOwner: boolean;
};

function subscribeToTheme(onChange: () => void) {
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
  return () => observer.disconnect();
}

function getThemeSnapshot() {
  return document.documentElement.classList.contains("dark");
}

function SectionTitle({ icon, children }: { icon: Parameters<typeof Icon>[0]["name"]; children: React.ReactNode }) {
  return (
    <h3 className="flex items-center gap-2 text-xs font-semibold text-muted">
      <Icon name={icon} size={15} />
      {children}
    </h3>
  );
}

export function ProfileMenu({ user, roleLabel, organisation, isOwner }: ProfileMenuProps) {
  const router = useRouter();
  const dialogRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState<string>("");
  const [feedback, setFeedback] = useState<ActionResult | null>(null);
  const [newPassword, setNewPassword] = useState("");
  const [confirmNew, setConfirmNew] = useState("");
  const dark = useSyncExternalStore(subscribeToTheme, getThemeSnapshot, () => false);
  const theme: "light" | "dark" = dark ? "dark" : "light";

  const parts = user.name.trim().split(/\s+/);
  const photoSrc = user.image ? `/api/files/${user.image}` : null;
  const logoSrc = organisation.logoKey ? `/api/files/${organisation.logoKey}` : null;

  useEffect(() => {
    if (!open) return;
    closeRef.current?.focus();
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(false);
    }
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = previous;
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  async function run(key: string, task: () => Promise<ActionResult>) {
    if (busy) return;
    setBusy(key);
    setFeedback(null);
    try {
      const result = await task();
      setFeedback(result);
      if (result.ok) router.refresh();
    } catch {
      setFeedback({ ok: false, message: "Could not save. Try again." });
    } finally {
      setBusy("");
    }
  }

  function uploadPhoto(form: HTMLFormElement) {
    const data = new FormData(form);
    void run("photo", async () => {
      const result = await updateProfilePhoto(data);
      if (result.ok) form.reset();
      return result;
    });
  }

  function uploadLogo(form: HTMLFormElement) {
    const data = new FormData(form);
    void run("logo", async () => {
      const result = await updateOrganisationLogo(data);
      if (result.ok) form.reset();
      return result;
    });
  }

  function applyTheme(next: "light" | "dark") {
    document.documentElement.classList.toggle("dark", next === "dark");
    try {
      localStorage.setItem("eduman-theme", next);
    } catch {
      // Storage can be unavailable in private mode; theming still works for this page.
    }
  }

  async function changePassword(form: HTMLFormElement) {
    const data = new FormData(form);
    const currentPassword = String(data.get("currentPassword") ?? "");
    const newPassword = String(data.get("newPassword") ?? "");
    const confirmPassword = String(data.get("confirmPassword") ?? "");
    if (newPassword !== confirmPassword) {
      setFeedback({ ok: false, message: "The new passwords do not match." });
      return;
    }
    if (!passwordRules(newPassword).every((rule) => rule.pass)) {
      setFeedback({ ok: false, message: "Use at least 8 characters with a letter and a number." });
      return;
    }
    void run("password", async () => {
      const { error } = await authClient.changePassword({
        currentPassword,
        newPassword,
        revokeOtherSessions: false,
      });
      if (error) {
        return { ok: false, message: error.message ?? "Could not change the password." };
      }
      form.reset();
      setNewPassword("");
      setConfirmNew("");
      return { ok: true, message: "Password changed." };
    });
  }

  async function signOut() {
    setBusy("signout");
    try {
      await authClient.signOut();
    } finally {
      router.replace("/login");
      router.refresh();
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={() => {
          setFeedback(null);
          setOpen(true);
        }}
        className="press group flex min-h-11 min-w-11 items-center justify-center rounded-full p-0.5 hover:bg-surface-2"
        aria-label="Open your profile"
        aria-haspopup="dialog"
        title="Your profile"
      >
        <span className="rounded-full ring-2 ring-white/70 transition group-hover:ring-primary/40 dark:ring-white/10">
          <Avatar first={parts[0] ?? "?"} last={parts[1]} src={photoSrc} size="sm" />
        </span>
      </button>

      {open && typeof document !== "undefined" ? createPortal(
        <div
          className="fixed inset-0 z-[70] bg-[#08161c]/40 backdrop-blur-[3px]"
          onClick={(event) => {
            if (event.target === event.currentTarget) setOpen(false);
          }}
        >
          <div
            ref={dialogRef}
            role="dialog"
            aria-modal="true"
            aria-label="Your profile"
            className="menu-sheet glass-strong fixed inset-y-0 right-0 flex w-full max-w-md flex-col rounded-l-3xl border-y-0 border-r-0"
          >
            <header className="flex items-center justify-between border-b border-[color:var(--glass-line)] px-5 py-4">
              <div>
                <h2 className="font-display text-xl leading-none text-ink">Your profile</h2>
                <p className="mt-1 text-xs text-muted">Photo, details, institute and appearance.</p>
              </div>
              <button
                ref={closeRef}
                type="button"
                onClick={() => setOpen(false)}
                className="btn-ghost min-h-9 px-2"
                aria-label="Close profile"
              >
                <Icon name="close" size={19} />
              </button>
            </header>

            <div className="flex-1 space-y-5 overflow-y-auto px-5 py-5">
              <div className="card flex items-center gap-4 p-4">
                <Avatar first={parts[0] ?? "?"} last={parts[1]} src={photoSrc} size="xl" />
                <div className="min-w-0">
                  <p className="truncate font-display text-xl leading-tight text-ink">{user.name}</p>
                  <p className="truncate text-xs text-muted">{user.email}</p>
                  <span className="badge-primary mt-2">{roleLabel}</span>
                </div>
              </div>

              {feedback ? (
                <div
                  role="status"
                  className={`flex items-start gap-2 rounded-xl border px-3 py-2.5 text-sm ${
                    feedback.ok
                      ? "border-accent/30 bg-accent-soft/50 text-accent"
                      : "border-danger/30 bg-red-50 text-danger dark:bg-red-950/40"
                  }`}
                >
                  <Icon name={feedback.ok ? "check-circle" : "x-circle"} size={17} className="mt-0.5 shrink-0" />
                  <span>{feedback.message}</span>
                </div>
              ) : null}

              <section className="space-y-2.5">
                <SectionTitle icon="camera">Profile photo</SectionTitle>
                <form
                  onSubmit={(event) => {
                    event.preventDefault();
                    uploadPhoto(event.currentTarget);
                  }}
                  className="flex flex-col gap-2 sm:flex-row sm:items-center"
                >
                  <input
                    type="file"
                    name="photo"
                    accept="image/png,image/jpeg,image/webp"
                    aria-label="Choose a profile photo"
                    className="input min-h-9 flex-1 py-1 text-xs file:mr-2 file:rounded-lg file:border-0 file:bg-primary-soft file:px-2.5 file:py-1.5 file:text-xs file:font-semibold file:text-primary-deep"
                  />
                  <button type="submit" className="btn-primary btn-sm" disabled={busy === "photo"}>
                    {busy === "photo" ? "Uploading…" : "Upload"}
                  </button>
                </form>
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs text-muted">PNG, JPG or WebP. Up to 5 MB. Used for your role in every institute.</p>
                  {photoSrc ? (
                    <button
                      type="button"
                      className="btn-ghost btn-sm shrink-0 text-danger"
                      disabled={busy === "remove-photo"}
                      onClick={() => void run("remove-photo", removeProfilePhoto)}
                    >
                      Remove
                    </button>
                  ) : null}
                </div>
              </section>

              <section className="space-y-2.5 border-t border-[color:var(--glass-line)] pt-5">
                <SectionTitle icon="user">Your details</SectionTitle>
                <form
                  onSubmit={(event) => {
                    event.preventDefault();
                    const data = new FormData(event.currentTarget);
                    void run("name", () => updateProfileName(data));
                  }}
                  className="space-y-3"
                >
                  <div>
                    <label htmlFor="profile-name" className="label">
                      Full name
                    </label>
                    <input
                      id="profile-name"
                      name="name"
                      defaultValue={user.name}
                      required
                      minLength={2}
                      maxLength={80}
                      className="input"
                    />
                  </div>
                  <div>
                    <label htmlFor="profile-email" className="label">
                      Email
                    </label>
                    <input id="profile-email" value={user.email} readOnly className="input opacity-70" />
                    <p className="hint">Email is used to sign in and cannot be changed here.</p>
                  </div>
                  <button type="submit" className="btn-primary btn-sm" disabled={busy === "name"}>
                    {busy === "name" ? "Saving…" : "Save details"}
                  </button>
                </form>
              </section>

              <section className="space-y-2.5 border-t border-[color:var(--glass-line)] pt-5">
                <SectionTitle icon="building">Institute</SectionTitle>
                <div className="card flex items-center gap-3 p-3">
                  <span className="grid h-12 w-12 shrink-0 place-items-center overflow-hidden rounded-xl bg-primary-soft text-primary-deep">
                    {logoSrc ? (
                      <Image
                        src={logoSrc}
                        alt=""
                        width={48}
                        height={48}
                        className="h-full w-full object-cover"
                        unoptimized
                      />
                    ) : (
                      <Icon name="building" size={22} />
                    )}
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-ink">{organisation.name}</p>
                    <p className="font-mono text-[11px] text-muted">{organisation.code}</p>
                  </div>
                </div>
                {isOwner ? (
                  <>
                    <form
                      onSubmit={(event) => {
                        event.preventDefault();
                        uploadLogo(event.currentTarget);
                      }}
                      className="flex flex-col gap-2 sm:flex-row sm:items-center"
                    >
                      <input
                        type="file"
                        name="logo"
                        accept="image/png,image/jpeg,image/webp"
                        aria-label="Choose an institute logo"
                        className="input min-h-9 flex-1 py-1 text-xs file:mr-2 file:rounded-lg file:border-0 file:bg-primary-soft file:px-2.5 file:py-1.5 file:text-xs file:font-semibold file:text-primary-deep"
                      />
                      <button type="submit" className="btn-secondary btn-sm" disabled={busy === "logo"}>
                        {busy === "logo" ? "Uploading…" : "Upload logo"}
                      </button>
                    </form>
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs text-muted">Shown on receipts, the sidebar and your institute page.</p>
                      {logoSrc ? (
                        <button
                          type="button"
                          className="btn-ghost btn-sm shrink-0 text-danger"
                          disabled={busy === "remove-logo"}
                          onClick={() => void run("remove-logo", removeOrganisationLogo)}
                        >
                          Remove
                        </button>
                      ) : null}
                    </div>
                    <Link
                      href="/institute"
                      onClick={() => setOpen(false)}
                      className="btn-secondary btn-sm w-full justify-between"
                    >
                      Open the Institute section
                      <Icon name="arrow-right" size={15} />
                    </Link>
                  </>
                ) : (
                  <p className="text-xs text-muted">Only an Owner / Principal can change the institute logo.</p>
                )}
              </section>

              <section className="space-y-2.5 border-t border-[color:var(--glass-line)] pt-5">
                <SectionTitle icon="palette">Appearance</SectionTitle>
                <div className="grid grid-cols-2 gap-2" role="group" aria-label="Theme">
                  <button
                    type="button"
                    onClick={() => applyTheme("light")}
                    aria-pressed={theme === "light"}
                    className={theme === "light" ? "btn-primary btn-sm" : "btn-secondary btn-sm"}
                  >
                    <Icon name="sun" size={16} /> Light
                  </button>
                  <button
                    type="button"
                    onClick={() => applyTheme("dark")}
                    aria-pressed={theme === "dark"}
                    className={theme === "dark" ? "btn-primary btn-sm" : "btn-secondary btn-sm"}
                  >
                    <Icon name="moon" size={16} /> Dark
                  </button>
                </div>
              </section>

              <section className="space-y-2.5 border-t border-[color:var(--glass-line)] pt-5">
                <SectionTitle icon="key">Change password</SectionTitle>
                <form
                  onSubmit={(event) => {
                    event.preventDefault();
                    changePassword(event.currentTarget);
                  }}
                  className="space-y-3"
                >
                  <div>
                    <label htmlFor="current-password" className="label">
                      Current password
                    </label>
                    <input
                      id="current-password"
                      name="currentPassword"
                      type="password"
                      required
                      autoComplete="current-password"
                      className="input"
                    />
                  </div>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div>
                      <label htmlFor="new-password" className="label">
                        New password
                      </label>
                      <input
                        id="new-password"
                        name="newPassword"
                        type="password"
                        required
                        minLength={8}
                        autoComplete="new-password"
                        className="input"
                        value={newPassword}
                        onChange={(event) => setNewPassword(event.target.value)}
                      />
                    </div>
                    <div>
                      <label htmlFor="confirm-password" className="label">
                        Confirm password
                      </label>
                      <input
                        id="confirm-password"
                        name="confirmPassword"
                        type="password"
                        required
                        minLength={8}
                        autoComplete="new-password"
                        className="input"
                        value={confirmNew}
                        onChange={(event) => setConfirmNew(event.target.value)}
                      />
                    </div>
                  </div>
                  <PasswordChecklist password={newPassword} confirm={confirmNew} showMatch />
                  <button type="submit" className="btn-secondary btn-sm" disabled={busy === "password"}>
                    {busy === "password" ? "Changing…" : "Change password"}
                  </button>
                </form>
              </section>
            </div>

            <footer className="border-t border-[color:var(--glass-line)] px-5 py-4">
              <button
                type="button"
                onClick={signOut}
                disabled={busy === "signout"}
                className="btn-secondary w-full justify-start text-danger"
              >
                <Icon name="logout" size={17} />
                {busy === "signout" ? "Signing out…" : "Sign out"}
              </button>
            </footer>
          </div>
        </div>,
        document.body,
      ) : null}
    </>
  );
}
