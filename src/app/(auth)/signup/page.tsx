import type { Metadata } from "next";
import { Suspense } from "react";
import { SignupForm } from "@/components/auth/signup-form";

export const metadata: Metadata = { title: "Create account" };

export default function SignupPage() {
  const googleEnabled = Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET);

  return (
    <>
      <h1 className="font-display text-3xl tracking-tight text-ink">Create your account</h1>
      <p className="mt-1 text-sm text-muted">
        Start a new institute workspace, or accept a staff or parent invitation.
      </p>
      <div className="mt-6">
        <Suspense fallback={<div className="h-96 animate-pulse rounded-3xl bg-surface-2" />}>
          <SignupForm googleEnabled={googleEnabled} />
        </Suspense>
      </div>
    </>
  );
}
