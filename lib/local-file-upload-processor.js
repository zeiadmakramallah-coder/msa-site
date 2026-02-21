import crypto from "crypto";
import sharp from "sharp";
import { createPhotoForEvent, updateUploadJob } from "./data-store";
import { writeLocalOriginal, writeLocalVariant } from "./local-storage";

function checksumSha256(buffer) {
  return crypto.createHash("sha256").update(buffer).digest("hex");
}

function randomPhotoId() {
  if (crypto.randomUUID) return crypto.randomUUID();
  return checksumSha256(Buffer.from(`${Date.now()}-${Math.random()}`)).slice(0, 24);
}

async function blurDataUrl(buffer) {
  const tiny = await sharp(buffer)
    .rotate()
    .resize({ width: 20, withoutEnlargement: true })
    .jpeg({ quality: 45 })
    .toBuffer();
  return `data:image/jpeg;base64,${tiny.toString("base64")}`;
}

async function writeVariants({ eventId, photoId, originalBuffer }) {
  const variants = {
    thumb320: null,
    grid640: null,
    lightbox1280: null,
    download2048: null,
  };

  const defs = [
    { width: 320, name: "320.webp", field: "thumb320", format: "webp", quality: 76 },
    { width: 640, name: "640.webp", field: "grid640", format: "webp", quality: 80 },
    {
      width: 1280,
      name: "1280.webp",
      field: "lightbox1280",
      format: "webp",
      quality: 82,
    },
    {
      width: 2048,
      name: "2048.jpg",
      field: "download2048",
      format: "jpeg",
      quality: 87,
    },
  ];

  for (const def of defs) {
    const resized = await sharp(originalBuffer)
      .rotate()
      .resize({ width: def.width, withoutEnlargement: true })
      .toFormat(def.format, { quality: def.quality })
      .toBuffer();

    const written = await writeLocalVariant({
      eventId,
      photoId,
      filename: def.name,
      buffer: resized,
    });
    variants[def.field] = written.url;
  }

  return variants;
}

export async function processLocalUploadFile({
  uploadJobId,
  eventId,
  filename,
  mimeType,
  fileBuffer,
}) {
  await updateUploadJob(uploadJobId, { status: "PROCESSING", error: null });

  try {
    const metadata = await sharp(fileBuffer).metadata();
    const photoId = randomPhotoId();
    const original = await writeLocalOriginal({
      eventId,
      photoId,
      filename,
      mimeType,
      buffer: fileBuffer,
    });
    const variants = await writeVariants({
      eventId,
      photoId,
      originalBuffer: fileBuffer,
    });

    const photo = await createPhotoForEvent({
      id: photoId,
      eventId,
      originalKey: original.key,
      width: Number(metadata.width || 1),
      height: Number(metadata.height || 1),
      mimeType: mimeType || "application/octet-stream",
      originalBytes: fileBuffer.length,
      checksumSha256: checksumSha256(fileBuffer),
      blurDataURL: await blurDataUrl(fileBuffer),
      variants,
    });

    await updateUploadJob(uploadJobId, {
      status: "COMPLETED",
      error: null,
      metadata: {
        photoId: photo.id,
        variants,
        processedInline: true,
        storageBackend: "local",
      },
    });

    return photo;
  } catch (error) {
    await updateUploadJob(uploadJobId, {
      status: "FAILED",
      error: error.message || "Local upload processing failed",
    });
    throw error;
  }
}
