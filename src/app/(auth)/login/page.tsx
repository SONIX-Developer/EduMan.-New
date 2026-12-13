import type { Metadata } from "next";
import { Suspense } from "react";
import { LoginForm } from "@/components/auth/login-form";

export const metadata: Metadata = { title: "Sign in" };

export default function LoginPage() {
  return (
    <>
      <h1 className="text-2xl font-bold tracking-tight text-ink">Welcome back</h1>
      <p className="mt-1 text-sm text-muted">Sign in to your EduMan workspace.</p>
      <div className="mt-6">
        <Suspense fallback={<div className="h-64 animate-pulse rounded bg-surface-2" />}>
          <LoginForm />
        </Suspense>
      </div>
    </>
  );
}
