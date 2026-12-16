import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { user } from "@/lib/db/schema";
import { checkEmailDeliverable, isDemoEmail } from "@/lib/email-check";
import { rateLimit } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const email = (new URL(request.url).searchParams.get("email") ?? "").trim().toLowerCase();
  if (!email) {
    return NextResponse.json({ ok: false, status: "invalid", message: "Enter your email address." });
  }

  const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
  const limit = await rateLimit(`email-check:${ip}`, 30, 10 * 60);
  if (!limit.allowed) {
    return NextResponse.json({ ok: true, status: "ok" });
  }

  const check = await checkEmailDeliverable(email);
  if (!check.ok) {
    return NextResponse.json({ ok: false, status: check.status, message: check.message });
  }

  if (!isDemoEmail(email)) {
    try {
      const rows = await getDb()
        .select({ id: user.id })
        .from(user)
        .where(eq(user.email, email))
        .limit(1);
      if (rows.length > 0) {
        return NextResponse.json({
          ok: false,
          status: "registered",
          message: "This email already has an account. Sign in instead.",
        });
      }
    } catch {
      // If the lookup fails, continue with the domain result.
    }
  }

  return NextResponse.json({ ok: true, status: "ok", message: "Email looks good." });
}
