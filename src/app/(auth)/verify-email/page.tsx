import type { Metadata } from "next";
import Link from "next/link";
import { Alert } from "@/components/ui";
import { ResendVerification } from "@/components/auth/resend-verification";

export const metadata: Metadata = { title: "Verify your email" };

export default async function VerifyEmailPage({
  searchParams,
}: {
  searchParams: Promise<{ email?: string; error?: string }>;
}) {
  const params = await searchParams;

  return (
    <>
      <h1 className="text-2xl font-bold tracking-tight text-ink">Check your email</h1>
      <p className="mt-1 text-sm text-muted">
        We sent a verification link{params.email ? ` to ${params.email}` : ""}. Open it to activate your
        account, then sign in.
      </p>
      {params.error ? (
        <div className="mt-4">
          <Alert tone="error">{params.error}</Alert>
        </div>
      ) : null}
      <div className="mt-6 space-y-4">
        <ResendVerification email={params.email} />
        <Link href="/login" className="btn-secondary w-full">
          Back to sign in
        </Link>
      </div>
    </>
  );
}
