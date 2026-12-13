import Image from "next/image";
import Link from "next/link";
import { and, eq, gt } from "drizzle-orm";
import { acceptInvitation } from "@/app/actions/auth";
import { SignOutButton } from "@/components/app/sign-out";
import { Alert, Badge } from "@/components/ui";
import { getDb } from "@/lib/db";
import { invitations, organisations, students } from "@/lib/db/schema";
import { getSession } from "@/lib/session";

export const dynamic = "force-dynamic";

export default async function InvitePage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const db = getDb();

  const rows = await db
    .select({ invitation: invitations, organisation: organisations, student: students })
    .from(invitations)
    .innerJoin(organisations, eq(organisations.id, invitations.organisationId))
    .leftJoin(students, eq(students.id, invitations.studentId))
    .where(
      and(
        eq(invitations.token, token),
        eq(invitations.status, "pending"),
        gt(invitations.expiresAt, new Date()),
      ),
    )
    .limit(1);

  const row = rows[0];
  const session = await getSession();
  const emailMatches =
    row && session?.user && session.user.email.toLowerCase() === row.invitation.email.toLowerCase();

  return (
    <div className="flex min-h-dvh items-center justify-center bg-canvas px-4 py-10">
      <div className="w-full max-w-md">
        <div className="mb-6 flex items-center justify-center gap-2.5">
          <Image src="/images/eduman-logo-symbol.png" alt="" width={36} height={36} className="h-9 w-9" />
          <span className="font-display text-3xl text-ink">EduMan.</span>
        </div>

        <div className="card card-pad">
          {!row ? (
            <>
              <h1 className="text-xl font-bold text-ink">Invitation unavailable</h1>
              <p className="mt-2 text-sm text-muted">
                This invitation is invalid, already accepted or expired. Ask the institute administrator for a
                new invitation.
              </p>
              <Link href="/login" className="btn-secondary mt-5 w-full">
                Go to sign in
              </Link>
            </>
          ) : (
            <>
              <p className="text-xs font-semibold uppercase tracking-wider text-muted">Invitation</p>
              <h1 className="mt-1 text-xl font-bold text-ink">Join {row.organisation.name}</h1>
              <p className="mt-2 text-sm text-muted">
                You were invited as a{" "}
                <Badge tone="primary">{row.invitation.role === "parent" ? "Parent" : "Teacher / Staff"}</Badge>{" "}
                to {row.organisation.name}.
              </p>
              {row.student ? (
                <Alert tone="info">
                  This parent invitation is linked to {row.student.firstName} {row.student.lastName} (
                  {row.student.uid}). Staff must have verified this link.
                </Alert>
              ) : null}

              <div className="mt-5">
                {!session?.user ? (
                  <div className="space-y-3">
                    <p className="text-sm text-muted">
                      Sign in or create an account with <strong className="text-ink">{row.invitation.email}</strong>{" "}
                      to accept.
                    </p>
                    <Link
                      href={`/login?next=${encodeURIComponent(`/invite/${token}`)}`}
                      className="btn-primary w-full"
                    >
                      Sign in to accept
                    </Link>
                    <Link
                      href={`/signup?next=${encodeURIComponent(`/invite/${token}`)}`}
                      className="btn-secondary w-full"
                    >
                      Create an account
                    </Link>
                  </div>
                ) : emailMatches ? (
                  <form action={acceptInvitation}>
                    <input type="hidden" name="token" value={token} />
                    <button type="submit" className="btn-primary w-full">
                      Accept invitation
                    </button>
                  </form>
                ) : (
                  <div className="space-y-3">
                    <Alert tone="warning">
                      You are signed in as {session.user.email}. This invitation was sent to{" "}
                      {row.invitation.email}.
                    </Alert>
                    <SignOutButton />
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
