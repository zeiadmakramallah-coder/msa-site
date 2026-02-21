import fs from "fs/promises";
import path from "path";

const ROOT_PUBLIC_DIR = path.join(process.cwd(), "public");
const LOCAL_MEDIA_ROOT = "__local-gallery";

function sanitizeSegment(value) {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 120);
}

function extFromMimeType(mimeType) {
  const lower = (mimeType || "").toLowerCase();
  if (lower.includes("jpeg") || lower.includes("jpg")) return ".jpg";
  if (lower.includes("png")) return ".png";
  if (lower.includes("webp")) return ".webp";
  if (lower.includes("gif")) return ".gif";
  if (lower.includes("heic")) return ".heic";
  return ".bin";
}

function extFromFilename(filename, fallbackMimeType) {
  const ext = path.extname(filename || "").trim().toLowerCase();
  if (ext && ext.length <= 10) {
    return ext;
  }
  return extFromMimeType(fallbackMimeType);
}

async function ensureParentDir(absolutePath) {
  const dir = path.dirname(absolutePath);
  await fs.mkdir(dir, { recursive: true });
}

function toPublicUrl(relativePath) {
  return `/${relativePath.replace(/^[\\/]+/, "").split(path.sep).join("/")}`;
}

export function localOriginalKey(relativePath) {
  return `local://${relativePath.replace(/^[\\/]+/, "").split(path.sep).join("/")}`;
}

export function localKeyToUrl(key) {
  if (!key?.startsWith("local://")) {
    return null;
  }
  return toPublicUrl(key.slice("local://".length));
}

export async function writeLocalOriginal({
  eventId,
  photoId,
  filename,
  mimeType,
  buffer,
}) {
  const safeEvent = sanitizeSegment(eventId || "event");
  const ext = extFromFilename(filename, mimeType);
  const basename = sanitizeSegment(photoId || "photo");
  const relativePath = path.join(
    LOCAL_MEDIA_ROOT,
    "originals",
    safeEvent,
    `${basename}${ext}`,
  );
  const absolutePath = path.join(ROOT_PUBLIC_DIR, relativePath);
  await ensureParentDir(absolutePath);
  await fs.writeFile(absolutePath, buffer);
  return {
    key: localOriginalKey(relativePath),
    url: toPublicUrl(relativePath),
    relativePath,
  };
}

export async function writeLocalVariant({
  eventId,
  photoId,
  filename,
  buffer,
}) {
  const safeEvent = sanitizeSegment(eventId || "event");
  const safePhoto = sanitizeSegment(photoId || "photo");
  const safeName = sanitizeSegment(filename || "variant.webp");

  const relativePath = path.join(
    LOCAL_MEDIA_ROOT,
    "variants",
    safeEvent,
    safePhoto,
    safeName,
  );
  const absolutePath = path.join(ROOT_PUBLIC_DIR, relativePath);
  await ensureParentDir(absolutePath);
  await fs.writeFile(absolutePath, buffer);
  return {
    key: localOriginalKey(relativePath),
    url: toPublicUrl(relativePath),
    relativePath,
  };
}
