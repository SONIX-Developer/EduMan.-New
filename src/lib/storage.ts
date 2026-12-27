import { getCloudflareContext } from "@opennextjs/cloudflare";
import { AwsClient } from "aws4fetch";
import { eq } from "drizzle-orm";
import { getDb } from "./db";
import { attachments, objectBlobs } from "./db/schema";
import { newId } from "./ids";
import { logError } from "./log";

const MAX_BYTES = 5 * 1024 * 1024;

const ALLOWED_TYPES = new Set([
  "application/pdf",
  "image/png",
  "image/jpeg",
  "image/webp",
  "text/plain",
]);

export type StoredAttachment = {
  id: string;
  name: string;
  contentType: string;
  size: number;
  storageKey: string;
};

export type FileValidation = {
  ok: boolean;
  error?: string;
  contentType?: string;
  bytes?: Uint8Array;
};

function startsWith(bytes: Uint8Array, signature: number[]): boolean {
  if (bytes.length < signature.length) return false;
  return signature.every((value, index) => bytes[index] === value);
}

function detectContentType(bytes: Uint8Array, declared: string): string | null {
  if (startsWith(bytes, [0x25, 0x50, 0x44, 0x46])) return "application/pdf";
  if (startsWith(bytes, [0x89, 0x50, 0x4e, 0x47])) return "image/png";
  if (startsWith(bytes, [0xff, 0xd8, 0xff])) return "image/jpeg";
  if (
    bytes.length > 12 &&
    startsWith(bytes, [0x52, 0x49, 0x46, 0x46]) &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return "image/webp";
  }
  if (declared === "text/plain") return "text/plain";
  return null;
}

export async function validateUpload(file: File | null): Promise<FileValidation> {
  if (!file || file.size === 0) return { ok: false, error: "Choose a file to upload." };
  if (file.size > MAX_BYTES) return { ok: false, error: "File must be 5 MB or smaller." };
  if (!ALLOWED_TYPES.has(file.type)) {
    return { ok: false, error: "Allowed file types: PDF, PNG, JPEG, WebP, plain text." };
  }

  const bytes = new Uint8Array(await file.arrayBuffer());
  const detected = detectContentType(bytes, file.type);
  if (!detected) {
    return { ok: false, error: "The file content does not match its type." };
  }
  return { ok: true, contentType: detected, bytes };
}

type R2Binding = {
  put: (key: string, value: Uint8Array, options?: { httpMetadata?: { contentType?: string } }) => Promise<unknown>;
  get: (key: string) => Promise<{ arrayBuffer: () => Promise<ArrayBuffer> } | null>;
};

function r2Binding(): R2Binding | null {
  try {
    const context = getCloudflareContext();
    const binding = (context.env as { R2?: R2Binding } | undefined)?.R2;
    return binding ?? null;
  } catch {
    return null;
  }
}

function s3Configured(): boolean {
  return Boolean(
    process.env.R2_ACCOUNT_ID &&
      process.env.R2_ACCESS_KEY_ID &&
      process.env.R2_SECRET_ACCESS_KEY &&
      process.env.R2_BUCKET,
  );
}

async function s3Put(key: string, bytes: Uint8Array, contentType: string) {
  const client = new AwsClient({
    accessKeyId: process.env.R2_ACCESS_KEY_ID!,
    secretAccessKey: process.env.R2_SECRET_ACCESS_KEY!,
    service: "s3",
    region: "auto",
  });
  const url = `https://${process.env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com/${process.env.R2_BUCKET}/${key}`;
  const response = await client.fetch(url, {
    method: "PUT",
    body: bytes as unknown as BodyInit,
    headers: { "Content-Type": contentType },
    signal: AbortSignal.timeout(15_000),
  });
  if (!response.ok) throw new Error(`R2 upload failed (${response.status})`);
}

async function s3Get(key: string): Promise<Uint8Array> {
  const client = new AwsClient({
    accessKeyId: process.env.R2_ACCESS_KEY_ID!,
    secretAccessKey: process.env.R2_SECRET_ACCESS_KEY!,
    service: "s3",
    region: "auto",
  });
  const url = `https://${process.env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com/${process.env.R2_BUCKET}/${key}`;
  const response = await client.fetch(url, { method: "GET", signal: AbortSignal.timeout(15_000) });
  if (!response.ok) throw new Error(`R2 download failed (${response.status})`);
  return new Uint8Array(await response.arrayBuffer());
}

export async function saveAttachment(input: {
  organisationId: string;
  file: File;
  membershipId: string;
  classworkId?: string | null;
  circularId?: string | null;
}): Promise<{ ok: true; attachment: StoredAttachment } | { ok: false; error: string }> {
  const validation = await validateUpload(input.file);
  if (!validation.ok || !validation.bytes || !validation.contentType) {
    return { ok: false, error: validation.error ?? "Invalid file." };
  }

  const storageKey = newId();
  const { bytes, contentType } = validation;

  try {
    const binding = r2Binding();
    if (binding) {
      await binding.put(storageKey, bytes, { httpMetadata: { contentType } });
    } else if (s3Configured()) {
      await s3Put(storageKey, bytes, contentType);
    } else {
      const db = getDb();
      await db.insert(objectBlobs).values({
        key: storageKey,
        contentType,
        size: bytes.byteLength,
        data: Buffer.from(bytes).toString("base64"),
      });
    }
  } catch (error) {
    logError("storage.write_failed", { error: error instanceof Error ? error.message : "unknown" });
    return { ok: false, error: "Could not store the file. Try again." };
  }

  const id = newId();
  const db = getDb();
  await db.insert(attachments).values({
    id,
    organisationId: input.organisationId,
    name: input.file.name.slice(0, 180),
    contentType,
    size: bytes.byteLength,
    storageKey,
    classworkId: input.classworkId ?? null,
    circularId: input.circularId ?? null,
    createdBy: input.membershipId,
  });

  return {
    ok: true,
    attachment: {
      id,
      name: input.file.name.slice(0, 180),
      contentType,
      size: bytes.byteLength,
      storageKey,
    },
  };
}

export async function readAttachment(
  attachmentId: string,
  organisationId: string,
): Promise<{ name: string; contentType: string; bytes: Uint8Array } | null> {
  const db = getDb();
  const rows = await db
    .select()
    .from(attachments)
    .where(eq(attachments.id, attachmentId))
    .limit(1);
  const attachment = rows[0];
  if (!attachment || attachment.organisationId !== organisationId) return null;

  try {
    const binding = r2Binding();
    if (binding) {
      const object = await binding.get(attachment.storageKey);
      if (!object) return null;
      return {
        name: attachment.name,
        contentType: attachment.contentType,
        bytes: new Uint8Array(await object.arrayBuffer()),
      };
    }
    if (s3Configured()) {
      return {
        name: attachment.name,
        contentType: attachment.contentType,
        bytes: await s3Get(attachment.storageKey),
      };
    }
    const blobs = await db
      .select()
      .from(objectBlobs)
      .where(eq(objectBlobs.key, attachment.storageKey))
      .limit(1);
    const blob = blobs[0];
    if (!blob) return null;
    return {
      name: attachment.name,
      contentType: attachment.contentType,
      bytes: new Uint8Array(Buffer.from(blob.data, "base64")),
    };
  } catch (error) {
    logError("storage.read_failed", { error: error instanceof Error ? error.message : "unknown" });
    return null;
  }
}
