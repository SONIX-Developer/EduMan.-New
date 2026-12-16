import type { Metadata } from "next";
import { Suspense } from "react";
import { DemoLogin } from "@/components/auth/demo-login";
import { LoginForm } from "@/components/auth/login-form";

export const metadata: Metadata = { title: "Sign in" };

export default function LoginPage() {
  const googleEnabled = Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET);

  return (
    <>
      <h1 className="font-display text-3xl tracking-tight text-ink">Welcome back</h1>
      <p className="mt-1 text-sm text-muted">Sign in to your EduMan workspace.</p>

      <div className="mt-5">
        <DemoLogin />
      </div>

      <div className="mt-6">
        <Suspense fallback={<div className="h-64 animate-pulse rounded-3xl bg-surface-2" />}>
          <LoginForm googleEnabled={googleEnabled} />
        </Suspense>
      </div>
    </>
  );
}
