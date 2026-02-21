import crypto from "crypto";
import sharp from "sharp";
import {
  fetchObjectBuffer,
  uploadVariantObject,
  variantObjectKey,
  variantPublicUrl,
} from "./aws";
import {
  createPhotoForEvent,
  findPhotoByOriginalKey,
  findUploadJobById,
  updateUploadJob,
} from "./data-store";

function sha256(buffer) {
  return crypto.createHash("sha256").update(buffer).digest("hex");
}

async function makeBlurDataUrl(imageBuffer) {
  const tiny = await sharp(imageBuffer)
    .rotate()
    .resize({ width: 20, withoutEnlargement: true })
    .jpeg({ quality: 45 })
    .toBuffer();
  return `data:image/jpeg;base64,${tiny.toString("base64")}`;
}

async function createAndUploadVariants({ eventId, uploadJobId, originalBuffer }) {
  const defs = [
    { width: 320, ext: "webp", format: "webp", quality: 76, type: "image/webp", field: "thumb320" },
    { width: 640, ext: "webp", format: "webp", quality: 80, type: "image/webp", field: "grid640" },
    {
      width: 1280,
      ext: "webp",
      format: "webp",
      quality: 82,
      type: "image/webp",
      field: "lightbox1280",
    },
    {
      width: 2048,
      ext: "jpg",
      format: "jpeg",
      quality: 87,
      type: "image/jpeg",
      field: "download2048",
    },
  ];

  const variants = {
    thumb320: null,
    grid640: null,
    lightbox1280: null,
    download2048: null,
  };

  for (const def of defs) {
    const resized = await sharp(originalBuffer)
      .rotate()
      .resize({ width: def.width, withoutEnlargement: true })
      .toFormat(def.format, { quality: def.quality })
      .toBuffer();

    const key = variantObjectKey(eventId, uploadJobId, `${def.width}.${def.ext}`);
    await uploadVariantObject({
      key,
      body: resized,
      contentType: def.type,
    });
    variants[def.field] = variantPublicUrl(key);
  }

  return variants;
}

export async function processUploadJobLocally(uploadJobId) {
  const job = await findUploadJobById(uploadJobId);
  if (!job) {
    throw new Error(`Upload job not found: ${uploadJobId}`);
  }

  await updateUploadJob(job.id, { status: "PROCESSING", error: null });

  try {
    const existing = await findPhotoByOriginalKey(job.originalKey);
    if (existing) {
      await updateUploadJob(job.id, {
        status: "COMPLETED",
        metadata: {
          ...(job.metadata || {}),
          photoId: existing.id,
          alreadyProcessed: true,
        },
      });
      return existing;
    }

    const original = await fetchObjectBuffer(job.originalKey);
    const metadata = await sharp(original.buffer).metadata();
    const blurDataURL = await makeBlurDataUrl(original.buffer);
    const variants = await createAndUploadVariants({
      eventId: job.eventId,
      uploadJobId: job.id,
      originalBuffer: original.buffer,
    });

    const photo = await createPhotoForEvent({
      eventId: job.eventId,
      originalKey: job.originalKey,
      width: Number(job.metadata?.width || metadata.width || 1),
      height: Number(job.metadata?.height || metadata.height || 1),
      mimeType: job.metadata?.mimeType || original.contentType || "image/jpeg",
      originalBytes: Number(job.metadata?.originalBytes || original.contentLength),
      checksumSha256: job.metadata?.checksumSha256 || sha256(original.buffer),
      blurDataURL,
      variants,
    });

    await updateUploadJob(job.id, {
      status: "COMPLETED",
      error: null,
      metadata: {
        ...(job.metadata || {}),
        photoId: photo.id,
        variants,
        processedInline: true,
        processedAt: new Date().toISOString(),
      },
    });

    return photo;
  } catch (error) {
    await updateUploadJob(job.id, {
      status: "FAILED",
      error: error.message || "Local processing failed",
    });
    throw error;
  }
}
