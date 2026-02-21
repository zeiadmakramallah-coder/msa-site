import crypto from "crypto";
import { PrismaClient } from "@prisma/client";
import { GetObjectCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import sharp from "sharp";

const prisma = new PrismaClient();

function getEnv(name, fallback = "") {
  return process.env[name] || fallback;
}

const AWS_REGION = getEnv("AWS_REGION", "us-east-1");
const AWS_S3_BUCKET = getEnv("AWS_S3_BUCKET");
const AWS_S3_VARIANTS_PREFIX = getEnv("AWS_S3_VARIANTS_PREFIX", "variants").replace(
  /\/+$/,
  "",
);
const AWS_CLOUDFRONT_BASE_URL = getEnv("AWS_CLOUDFRONT_BASE_URL");

const s3 = new S3Client({ region: AWS_REGION });

function streamToBuffer(stream) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    stream.on("data", (chunk) => chunks.push(chunk));
    stream.on("error", reject);
    stream.on("end", () => resolve(Buffer.concat(chunks)));
  });
}

function sha256(buffer) {
  return crypto.createHash("sha256").update(buffer).digest("hex");
}

function variantKey(eventId, photoId, filename) {
  return `${AWS_S3_VARIANTS_PREFIX}/${eventId}/${photoId}/${filename}`;
}

function variantUrl(key) {
  if (AWS_CLOUDFRONT_BASE_URL) {
    return `${AWS_CLOUDFRONT_BASE_URL.replace(/\/+$/, "")}/${key}`;
  }
  return `https://${AWS_S3_BUCKET}.s3.${AWS_REGION}.amazonaws.com/${key}`;
}

async function putVariant(key, body, contentType) {
  await s3.send(
    new PutObjectCommand({
      Bucket: AWS_S3_BUCKET,
      Key: key,
      Body: body,
      ContentType: contentType,
      CacheControl: "public, max-age=31536000, immutable",
    }),
  );
}

async function createVariants(eventId, photoId, originalBuffer) {
  const defs = [
    { width: 320, filename: "320.webp", format: "webp", quality: 76, contentType: "image/webp" },
    { width: 640, filename: "640.webp", format: "webp", quality: 80, contentType: "image/webp" },
    {
      width: 1280,
      filename: "1280.webp",
      format: "webp",
      quality: 82,
      contentType: "image/webp",
    },
    {
      width: 2048,
      filename: "2048.jpg",
      format: "jpeg",
      quality: 87,
      contentType: "image/jpeg",
    },
  ];

  const variants = {};
  for (const def of defs) {
    const buffer = await sharp(originalBuffer)
      .rotate()
      .resize({ width: def.width, withoutEnlargement: true })
      .toFormat(def.format, { quality: def.quality })
      .toBuffer();
    const key = variantKey(eventId, photoId, def.filename);
    await putVariant(key, buffer, def.contentType);

    if (def.width === 320) variants.thumb320 = variantUrl(key);
    if (def.width === 640) variants.grid640 = variantUrl(key);
    if (def.width === 1280) variants.lightbox1280 = variantUrl(key);
    if (def.width === 2048) variants.download2048 = variantUrl(key);
  }
  return variants;
}

async function buildBlurDataUrl(originalBuffer) {
  const tiny = await sharp(originalBuffer)
    .rotate()
    .resize({ width: 20, withoutEnlargement: true })
    .jpeg({ quality: 45 })
    .toBuffer();
  return `data:image/jpeg;base64,${tiny.toString("base64")}`;
}

async function markJobFailed(jobId, errorMessage) {
  await prisma.uploadJob.update({
    where: { id: jobId },
    data: { status: "FAILED", error: errorMessage },
  });
}

async function processJob(jobId) {
  const job = await prisma.uploadJob.findUnique({
    where: { id: jobId },
    include: { event: true },
  });
  if (!job) return;

  await prisma.uploadJob.update({
    where: { id: job.id },
    data: { status: "PROCESSING", error: null },
  });

  try {
    const existing = await prisma.photo.findUnique({
      where: { originalKey: job.originalKey },
      select: { id: true },
    });
    if (existing) {
      await prisma.uploadJob.update({
        where: { id: job.id },
        data: { status: "COMPLETED" },
      });
      return;
    }

    const object = await s3.send(
      new GetObjectCommand({
        Bucket: AWS_S3_BUCKET,
        Key: job.originalKey,
      }),
    );
    if (!object.Body) {
      throw new Error("Original object has no data");
    }

    const originalBuffer = await streamToBuffer(object.Body);
    const metadata = await sharp(originalBuffer).metadata();
    const blurDataURL = await buildBlurDataUrl(originalBuffer);
    const checksumSha256 = job.metadata?.checksumSha256 || sha256(originalBuffer);
    const mimeType = job.metadata?.mimeType || object.ContentType || "image/jpeg";
    const originalBytes = BigInt(
      Number(job.metadata?.originalBytes || originalBuffer.length || object.ContentLength || 0),
    );

    const createdPhoto = await prisma.photo.create({
      data: {
        eventId: job.eventId,
        originalKey: job.originalKey,
        width: metadata.width || 1,
        height: metadata.height || 1,
        mimeType,
        originalBytes,
        checksumSha256,
        blurDataURL,
        variants: {
          thumb320: null,
          grid640: null,
          lightbox1280: null,
          download2048: null,
        },
      },
    });

    const variants = await createVariants(job.eventId, createdPhoto.id, originalBuffer);

    await prisma.$transaction([
      prisma.photo.update({
        where: { id: createdPhoto.id },
        data: { variants },
      }),
      prisma.event.update({
        where: { id: job.eventId },
        data: {
          photoCount: { increment: 1 },
          coverPhotoId: job.event.coverPhotoId || createdPhoto.id,
        },
      }),
      prisma.uploadJob.update({
        where: { id: job.id },
        data: {
          status: "COMPLETED",
          metadata: {
            ...(job.metadata || {}),
            variants,
          },
        },
      }),
    ]);
  } catch (error) {
    console.error(`Job ${jobId} failed`, error);
    await markJobFailed(jobId, error.message);
    throw error;
  }
}

export async function handler(event) {
  if (!AWS_S3_BUCKET) {
    throw new Error("Missing AWS_S3_BUCKET env for lambda-image-processor");
  }
  for (const record of event.Records || []) {
    const payload = JSON.parse(record.body || "{}");
    if (!payload.jobId) {
      continue;
    }
    await processJob(payload.jobId);
  }
}
