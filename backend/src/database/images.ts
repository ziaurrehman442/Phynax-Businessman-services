import "dotenv/config";
import { compressImage } from "./compress-image.js";
import { createHash, randomUUID } from "node:crypto";
import { access, rename, link, mkdir, readFile, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const imageDirectory = path.resolve(process.env.IMAGE_STORAGE_DIR ||
  fileURLToPath(new URL("../../upload/", import.meta.url)));
const previousDirectory = path.resolve(process.env.IMAGE_STORAGE_DIR ||
  fileURLToPath(new URL("../../storage/images/", import.meta.url)));
export const imageFolders = {
  user_profiles: "profiles", customer_family_members: "profiles",
  request_documents: "documents", wallet_bank_transfers: "receipts",
  platform_services: "catalog", service_sub_services: "catalog",
  conversation_messages: "messages", assistant_messages: "assistant",
  whatsapp_messages: "whatsapp", whatsapp_accounts: "whatsapp-qr",
  builder_images: "website-builder", audit_events: "audit",
} as const;
type ImageFolder = typeof imageFolders[keyof typeof imageFolders];
export const imageColumns: Record<string, string> = {
  user_profiles: "avatar_data", customer_family_members: "avatar_data",
  request_documents: "file_data", wallet_bank_transfers: "receipt_data",
  platform_services: "image_data", service_sub_services: "image_data",
  conversation_messages: "attachment_data", assistant_messages: "attachment_data",
  whatsapp_messages: "attachment_data", whatsapp_accounts: "qr_data", builder_images: "bytes",
};
const prefix = "disk-image:";
const reference = /^disk-image:([a-f0-9]{64}):([a-zA-Z0-9.+/-]+)$/;
const categorizedReference = /^disk-image:([a-z-]+)\/([a-f0-9]{64}):([a-zA-Z0-9.+/-]+)$/;
const extensions: Record<string, string> = {
  "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/gif": "gif",
  "image/svg+xml": "svg", "image/avif": "avif", binary: "img", url: "txt",
};
export function imageFile(folder: ImageFolder, hash: string, format: string) {
  return path.join(imageDirectory, folder, hash + "." + (extensions[format.toLowerCase()] ?? "img"));
}

async function persist(bytes: Buffer, format: string, folder: ImageFolder) {
  const hash = createHash("sha256").update(bytes).digest("hex");
  const target = imageFile(folder, hash, format);
  await mkdir(path.dirname(target), { recursive: true, mode: 0o700 });
  const temporary = target + "." + randomUUID();
  try {
    await writeFile(temporary, bytes, { flag: "wx", mode: 0o600, flush: true });
    try {
      await link(temporary, target);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "EEXIST") throw error;
      if (!(await readFile(target)).equals(bytes)) throw new Error("Stored image failed integrity check.");
    }
  } finally {
    await unlink(temporary).catch((error) => { if (error.code !== "ENOENT") throw error; });
  }
  return prefix + folder + "/" + hash + ":" + format;
}

async function storeBytes(bytes: Buffer, format: string, folder: ImageFolder, optimize: boolean) {
  if (!optimize || bytes.length < 12_000 || !["image/jpeg", "image/png", "image/webp", "binary"].includes(format))
    return persist(bytes, format, folder);
  const hash = createHash("sha256").update(bytes).digest("hex");
  const cache = path.join(imageDirectory, ".compression-v1", folder);
  const suffix = "." + format.replace("/", "-");
  const entry = path.join(cache, hash + suffix);
  let cached: string | undefined;
  try {
    cached = await readFile(entry, "utf8");
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
  }
  if (cached && /^[a-f0-9]{64}$/.test(cached)) {
    try {
      await access(imageFile(folder, cached, format));
      return prefix + folder + "/" + cached + ":" + format;
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
    }
  }
  const output = await compressImage(bytes, folder, format);
  const ref = await persist(output, format, folder);
  const resultHash = createHash("sha256").update(output).digest("hex");
  await mkdir(cache, { recursive: true, mode: 0o700 });
  // Publishing via rename prevents parallel uploads from seeing a partial hash.
  for (const file of new Set([entry, path.join(cache, resultHash + suffix)])) {
    const temp = file + "." + randomUUID();
    try {
      await writeFile(temp, resultHash, { mode: 0o600 });
      await rename(temp, file);
    } finally {
      await unlink(temp).catch(error => { if (error.code !== "ENOENT") throw error; });
    }
  }
  return ref;
}

export async function optimizeReference(value: string): Promise<string> {
  const match = categorizedReference.exec(value);
  if (!match) return value;
  const folder = match[1] as ImageFolder;
  if (!Object.values(imageFolders).includes(folder)) throw new Error("Unknown image folder");
  const hash = match[2]!, format = match[3]!;
  const bytes = await readFile(imageFile(folder, hash, format));
  if (createHash("sha256").update(bytes).digest("hex") !== hash) throw new Error("Image checksum mismatch");
  return storeBytes(bytes, format, folder, true);
}

export async function storeImage(value: string | null | undefined, folder: ImageFolder, optimize = true) {
  if (!value) return value ?? null;
  if (value.startsWith(prefix)) throw Object.assign(new Error("Invalid image input."), { statusCode: 400 });
  if (!/^data:image\//i.test(value)) return value;
  const match = /^data:(image\/[a-z0-9.+-]+);base64,([a-z0-9+/=\s]*)$/i.exec(value);
  if (match) {
    const bytes = Buffer.from(match[2]!, "base64");
    if (value === "data:" + match[1] + ";base64," + bytes.toString("base64"))
      return storeBytes(bytes, match[1]!, folder, optimize);
  }
  // Keep non-base64 data URLs byte-for-byte.
  return persist(Buffer.from(value), "url", folder);
}
export async function storeBuilderImage(bytes: Buffer, optimize = true) {
  return Buffer.from(await storeBytes(bytes, "binary", imageFolders.builder_images, optimize));
}
export async function loadImage(value: unknown) {
  if (typeof value !== "string" && !Buffer.isBuffer(value)) return value;
  if (Buffer.isBuffer(value) && !value.subarray(0, prefix.length).equals(Buffer.from(prefix))) return value;
  const ref = String(value);
  const current = categorizedReference.exec(ref);
  const legacy = reference.exec(ref);
  if (!current && !legacy) return value;
  const format = current ? current[3]! : legacy![2]!;
  const hash = current ? current[2]! : legacy![1]!;
  const folder = current?.[1] as ImageFolder;
  if (current && !Object.values(imageFolders).includes(folder)) throw new Error("Unknown upload folder.");
  const bytes = await readFile(current ? imageFile(folder, hash, format) : path.join(previousDirectory, hash.slice(0, 2), hash));
  if (legacy && createHash("sha256").update(bytes).digest("hex") !== hash) throw new Error("Legacy image failed integrity check.");
  if (format === "binary") return bytes;
  if (format === "url") return bytes.toString();
  return "data:" + format + ";base64," + bytes.toString("base64");
}

// Images in audit metadata can occur inside nested catalog edits.
export async function auditImages(value: any, reading = false, optimize = true): Promise<any> {
  if (typeof value === "string") {
    if (reading) return loadImage(value);
    if (value.startsWith(prefix)) throw Object.assign(new Error("Invalid audit value."), { statusCode: 400 });
    return /^data:image\//i.test(value) ? storeImage(value, imageFolders.audit_events, optimize) : value;
  }
  if (Array.isArray(value)) return Promise.all(value.map(item => auditImages(item, reading, optimize)));
  if (value && typeof value === "object") {
    return Object.fromEntries(await Promise.all(Object.entries(value).map(async ([key, item]) =>
      [key, await auditImages(item, reading, optimize)])));
  }
  return value;
}
