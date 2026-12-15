"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { recordAudit } from "@/lib/audit";
import { getDb } from "@/lib/db";
import { organisations } from "@/lib/db/schema";
import { saveAttachment } from "@/lib/storage";
import { requireContext } from "@/lib/session";

function back(path: string, key: "error" | "ok", message: string): never {
  redirect(`${path}${path.includes("?") ? "&" : "?"}${key}=${encodeURIComponent(message)}`);
}

const orgSchema = z.object({
  name: z.string().trim().min(2, "Enter the institute name.").max(120),
  address: z.string().trim().max(300).optional().default(""),
  phone: z.string().trim().max(30).optional().default(""),
  email: z.string().trim().email("Enter a valid email.").or(z.literal("")).optional().default(""),
  attendanceDefault: z.enum(["present", "unmarked"]).optional().default("present"),
});

export async function updateOrganisation(formData: FormData) {
  const context = await requireContext();
  const requested = String(formData.get("returnTo") ?? "/settings");
  const target = requested === "/institute" ? "/institute" : "/settings";
  if (context.role !== "owner") back(target, "error", "Only an Owner / Principal can change institute settings.");

  const parsed = orgSchema.safeParse({
    name: formData.get("name"),
    address: formData.get("address") ?? "",
    phone: formData.get("phone") ?? "",
    email: formData.get("email") ?? "",
    attendanceDefault: formData.get("attendanceDefault") ?? "present",
  });
  if (!parsed.success) back(target, "error", parsed.error.issues[0]?.message ?? "Check the form.");

  let logoKey = context.organisation.logoKey;
  const logo = formData.get("logo");
  if (logo instanceof File && logo.size > 0) {
    const result = await saveAttachment({
      organisationId: context.organisation.id,
      file: logo,
      membershipId: context.membership.id,
    });
    if (!result.ok) back(target, "error", result.error);
    logoKey = result.attachment.id;
  }

  const db = getDb();
  await db
    .update(organisations)
    .set({
      name: parsed.data.name,
      address: parsed.data.address || null,
      phone: parsed.data.phone || null,
      email: parsed.data.email || null,
      attendanceDefault: parsed.data.attendanceDefault,
      logoKey,
      updatedAt: new Date(),
    })
    .where(eq(organisations.id, context.organisation.id));

  await recordAudit({
    organisationId: context.organisation.id,
    actorUserId: context.user.id,
    action: "organisation.updated",
    entity: "organisation",
    entityId: context.organisation.id,
    summary: "Institute profile updated.",
  });

  revalidatePath("/");
  revalidatePath("/settings");
  revalidatePath("/institute");
  revalidatePath("/dashboard");
  redirect(`${target}?ok=Institute%20settings%20saved.`);
}
