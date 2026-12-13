import type { Metadata } from "next";
import { Suspense } from "react";
import { ResetPasswordForm } from "@/components/auth/reset-password-form";

export const metadata: Metadata = { title: "Choose a new password" };

export default function ResetPasswordPage() {
  return (
    <>
      <h1 className="text-2xl font-bold tracking-tight text-ink">Choose a new password</h1>
      <p className="mt-1 text-sm text-muted">Use at least 8 characters with a letter and a number.</p>
      <div className="mt-6">
        <Suspense fallback={<div className="h-64 animate-pulse rounded bg-surface-2" />}>
          <ResetPasswordForm />
        </Suspense>
      </div>
    </>
  );
}
