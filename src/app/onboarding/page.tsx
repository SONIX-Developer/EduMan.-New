import Image from "next/image";
import { redirect } from "next/navigation";
import { acceptInvitation, createOrganisation } from "@/app/actions/auth";
import { PageAlerts } from "@/components/app/page-alerts";
import { SignOutButton } from "@/components/app/sign-out";
import { ThemeToggle } from "@/components/theme-toggle";
import { Alert, Field } from "@/components/ui";
import { getAppContext, getPendingInvitations, getSession } from "@/lib/session";

export const dynamic = "force-dynamic";

function defaultSession(): { name: string; start: string; end: string } {
  const now = new Date();
  const year = now.getFullYear();
  const month = now.getMonth() + 1;
  const startYear = month >= 4 ? year : year - 1;
  return {
    name: `${startYear}-${String(startYear + 1).slice(2)}`,
    start: `${startYear}-04-01`,
    end: `${startYear + 1}-03-31`,
  };
}

export default async function OnboardingPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; ok?: string; new?: string }>;
}) {
  const session = await getSession();
  if (!session?.user) redirect("/login");

  const [params, pending] = await Promise.all([
    searchParams,
    getPendingInvitations(session.user.email),
  ]);

  const context = await getAppContext();
  // A signed-in owner can add another institute with ?new=1.
  const adding = Boolean(context && params.new);
  if (context && !adding) redirect("/dashboard");
  const defaults = defaultSession();

  return (
    <div className="min-h-dvh bg-canvas">
      <header className="glass sticky top-2 z-30 mx-2 mt-2 rounded-[2rem] sm:top-3 sm:mx-4 sm:mt-3">
        <div className="mx-auto flex h-16 max-w-5xl items-center justify-between px-4 sm:px-6">
          <div className="flex items-center gap-2.5">
            <Image src="/images/eduman-logo-symbol.png" alt="" width={48} height={48} className="h-11 w-11 object-contain" />
            <span className="font-display text-3xl tracking-tight text-ink">EduMan.</span>
          </div>
          <div className="flex items-center gap-2">
            <ThemeToggle compact />
            <SignOutButton compact />
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-4 py-8 sm:px-6 sm:py-12">
        <PageAlerts error={params.error} ok={params.ok} />
        <div className="mb-8">
          <p className="text-xs font-semibold uppercase tracking-wider text-muted">Welcome, {session.user.name}</p>
          <h1 className="mt-1 font-display text-2xl text-ink sm:text-3xl">
            {adding ? "Add an institute" : "Set up your workspace"}
          </h1>
          <p className="mt-1 text-sm text-muted">
            {adding
              ? "You will be the Owner / Principal of this new workspace. Your current institute stays as it is."
              : "Create a new institute, or accept an invitation from an institute that already uses EduMan."}
          </p>
        </div>

        {pending.length > 0 ? (
          <section className="card mb-6 overflow-hidden">
            <div className="border-b border-line bg-accent-soft/30 px-4 py-3">
              <h2 className="text-sm font-semibold text-accent">Pending invitations</h2>
            </div>
            <ul className="divide-y divide-line">
              {pending.map(({ invitation, organisation }) => (
                <li key={invitation.id} className="flex flex-col gap-3 px-4 py-4 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <p className="text-sm font-semibold text-ink">{organisation.name}</p>
                    <p className="mt-0.5 text-xs text-muted">
                      {invitation.role === "parent"
                        ? "Parent invitation with a verified child link"
                        : `${invitation.role === "owner" ? "Owner" : "Teacher"} invitation`}{" "}
                      · sent to {invitation.email}
                    </p>
                  </div>
                  <form action={acceptInvitation}>
                    <input type="hidden" name="token" value={invitation.token} />
                    <button type="submit" className="btn-primary btn-sm">
                      Accept invitation
                    </button>
                  </form>
                </li>
              ))}
            </ul>
          </section>
        ) : null}

        {pending.length > 0 ? (
          <div className="mb-6 flex items-center gap-3">
            <div className="h-[0.0625rem] flex-1 bg-line" />
            <span className="text-xs font-medium uppercase tracking-wider text-muted">or create a new institute</span>
            <div className="h-[0.0625rem] flex-1 bg-line" />
          </div>
        ) : null}

        <form action={createOrganisation} className="card card-pad space-y-5">
          <input type="hidden" name="mode" value={adding ? "add" : "create"} />
          <div>
            <h2 className="text-base font-semibold text-ink">Institute details</h2>
            <p className="mt-0.5 text-xs text-muted">You will be the Owner / Principal of this workspace.</p>
          </div>

          <Field label="Institute name" htmlFor="name" required>
            <input id="name" name="name" required className="input" placeholder="Sunrise Public School" />
          </Field>

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Institute email" htmlFor="email" hint="Optional, used on receipts and notices.">
              <input id="email" name="email" type="email" className="input" placeholder="office@sunrise.edu" />
            </Field>
            <Field label="Phone" htmlFor="phone">
              <input id="phone" name="phone" className="input" placeholder="+91 98765 43210" />
            </Field>
          </div>

          <Field label="Address" htmlFor="address">
            <textarea id="address" name="address" rows={2} className="input" placeholder="Street, city, state, PIN" />
          </Field>

          <div className="border-t border-line pt-5">
            <h2 className="text-base font-semibold text-ink">First academic session</h2>
            <p className="mt-0.5 text-xs text-muted">
              A session groups batches, attendance and fees. You can add more later.
            </p>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="Session name" htmlFor="sessionName" required>
              <input
                id="sessionName"
                name="sessionName"
                required
                defaultValue={defaults.name}
                className="input font-mono"
              />
            </Field>
            <Field label="Start date" htmlFor="startDate" required>
              <input id="startDate" name="startDate" type="date" required defaultValue={defaults.start} className="input" />
            </Field>
            <Field label="End date" htmlFor="endDate" required>
              <input id="endDate" name="endDate" type="date" required defaultValue={defaults.end} className="input" />
            </Field>
          </div>

          <Alert tone="info">
            EduMan never asks for real student documents during setup. Add only data your institute is allowed
            to process.
          </Alert>

          <button type="submit" className="btn-primary">
            Create institute
          </button>
        </form>
      </main>
    </div>
  );
}
