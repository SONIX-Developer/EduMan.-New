"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Icon } from "@/components/icons";
import { authClient } from "@/lib/auth-client";

export function SignOutButton({ compact = false }: { compact?: boolean }) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);

  async function signOut() {
    setLoading(true);
    try {
      await authClient.signOut();
    } finally {
      router.replace("/login");
      router.refresh();
    }
  }

  if (compact) {
    return (
      <button
        type="button"
        onClick={signOut}
        disabled={loading}
        className="btn-ghost min-h-9 px-2"
        aria-label={loading ? "Signing out" : "Sign out"}
        title="Sign out"
      >
        <Icon name="logout" size={18} />
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={signOut}
      disabled={loading}
      className="btn-secondary w-full justify-start px-3 text-sm"
    >
      <Icon name="logout" size={18} />
      {loading ? "Signing out…" : "Sign out"}
    </button>
  );
}
