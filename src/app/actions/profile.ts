"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { recordAudit } from "@/lib/audit";
import { getDb } from "@/lib/db";
import { organisations, user } from "@/lib/db/schema";
import { saveAttachment } from "@/lib/storage";
import { requireContext } from "@/lib/session";

export type ActionResult = { ok: boolean; message: string };

function refreshProfile() {
  revalidatePath("/", "layout");
}

const nameSchema = z
  .string()
  .trim()
  .min(2, "Enter at least 2 characters.")
  .max(80, "Name is too long.");

export async function updateProfileName(formData: FormData): Promise<ActionResult> {
  const context = await requireContext();
  const parsed = nameSchema.safeParse(String(formData.get("name") ?? ""));
  if (!parsed.success) {
    return { ok: false, message: parsed.error.issues[0]?.message ?? "Enter a valid name." };
  }

  const db = getDb();
  await db
    .update(user)
    .set({ name: parsed.data, updatedAt: new Date() })
    .where(eq(user.id, context.user.id));

  await recordAudit({
    organisationId: context.organisation.id,
    actorUserId: context.user.id,
    action: "profile.updated",
    entity: "user",
    entityId: context.user.id,
    summary: "Profile name updated.",
  });

  refreshProfile();
  return { ok: true, message: "Profile saved." };
}

export async function updateProfilePhoto(formData: FormData): Promise<ActionResult> {
  const context = await requireContext();
  const file = formData.get("photo");
  if (!(file instanceof File) || file.size === 0) {
    return { ok: false, message: "Choose a photo first." };
  }
  if (!["image/png", "image/jpeg", "image/webp"].includes(file.type)) {
    return { ok: false, message: "Use a PNG, JPG or WebP image." };
  }

  const saved = await saveAttachment({
    organisationId: context.organisation.id,
    file,
    membershipId: context.membership.id,
  });
  if (!saved.ok) return { ok: false, message: saved.error };

  const db = getDb();
  await db
    .update(user)
    .set({ image: saved.attachment.id, updatedAt: new Date() })
    .where(eq(user.id, context.user.id));

  await recordAudit({
    organisationId: context.organisation.id,
    actorUserId: context.user.id,
    action: "profile.photo_updated",
    entity: "user",
    entityId: context.user.id,
    summary: "Profile photo updated.",
  });

  refreshProfile();
  return { ok: true, message: "Profile photo updated." };
}

export async function removeProfilePhoto(): Promise<ActionResult> {
  const context = await requireContext();
  const db = getDb();
  await db
    .update(user)
    .set({ image: null, updatedAt: new Date() })
    .where(eq(user.id, context.user.id));

  await recordAudit({
    organisationId: context.organisation.id,
    actorUserId: context.user.id,
    action: "profile.photo_removed",
    entity: "user",
    entityId: context.user.id,
    summary: "Profile photo removed.",
  });

  refreshProfile();
  return { ok: true, message: "Profile photo removed." };
}

export async function updateOrganisationLogo(formData: FormData): Promise<ActionResult> {
  const context = await requireContext();
  if (context.role !== "owner") {
    return { ok: false, message: "Only an Owner / Principal can change the institute logo." };
  }
  const file = formData.get("logo");
  if (!(file instanceof File) || file.size === 0) {
    return { ok: false, message: "Choose a logo first." };
  }
  if (!["image/png", "image/jpeg", "image/webp"].includes(file.type)) {
    return { ok: false, message: "Use a PNG, JPG or WebP image." };
  }

  const saved = await saveAttachment({
    organisationId: context.organisation.id,
    file,
    membershipId: context.membership.id,
  });
  if (!saved.ok) return { ok: false, message: saved.error };

  const db = getDb();
  await db
    .update(organisations)
    .set({ logoKey: saved.attachment.id, updatedAt: new Date() })
    .where(eq(organisations.id, context.organisation.id));

  await recordAudit({
    organisationId: context.organisation.id,
    actorUserId: context.user.id,
    action: "organisation.logo_updated",
    entity: "organisation",
    entityId: context.organisation.id,
    summary: "Institute logo updated.",
  });

  refreshProfile();
  return { ok: true, message: "Institute logo updated." };
}

export async function removeOrganisationLogo(): Promise<ActionResult> {
  const context = await requireContext();
  if (context.role !== "owner") {
    return { ok: false, message: "Only an Owner / Principal can change the institute logo." };
  }
  const db = getDb();
  await db
    .update(organisations)
    .set({ logoKey: null, updatedAt: new Date() })
    .where(eq(organisations.id, context.organisation.id));

  await recordAudit({
    organisationId: context.organisation.id,
    actorUserId: context.user.id,
    action: "organisation.logo_removed",
    entity: "organisation",
    entityId: context.organisation.id,
    summary: "Institute logo removed.",
  });

  refreshProfile();
  return { ok: true, message: "Institute logo removed." };
}
