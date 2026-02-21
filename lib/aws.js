import {
  CompleteMultipartUploadCommand,
  CreateMultipartUploadCommand,
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
  UploadPartCommand,
} from "@aws-sdk/client-s3";
import { SQSClient, SendMessageCommand } from "@aws-sdk/client-sqs";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { env } from "./env";

const config = env();

function buildAwsConfig() {
  const awsConfig = {
    region: config.AWS_REGION,
  };
  if (config.AWS_ACCESS_KEY_ID && config.AWS_SECRET_ACCESS_KEY) {
    awsConfig.credentials = {
      accessKeyId: config.AWS_ACCESS_KEY_ID,
      secretAccessKey: config.AWS_SECRET_ACCESS_KEY,
    };
  }
  return awsConfig;
}

export const s3 = new S3Client(buildAwsConfig());
export const sqs = new SQSClient(buildAwsConfig());

function assertBucket() {
  if (!config.AWS_S3_BUCKET) {
    throw new Error("AWS_S3_BUCKET is required for storage operations.");
  }
  return config.AWS_S3_BUCKET;
}

export function s3Prefixes() {
  return {
    originals: config.AWS_S3_ORIGINALS_PREFIX.replace(/\/+$/, ""),
    variants: config.AWS_S3_VARIANTS_PREFIX.replace(/\/+$/, ""),
  };
}

function cleanFilename(filename) {
  return filename
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 120);
}

export function makeOriginalObjectKey(eventId, filename) {
  const { originals } = s3Prefixes();
  const safeName = cleanFilename(filename) || "upload.bin";
  return `${originals}/${eventId}/${Date.now()}-${safeName}`;
}

export function variantObjectKey(eventId, photoId, name) {
  const { variants } = s3Prefixes();
  return `${variants}/${eventId}/${photoId}/${name}`;
}

export function variantPublicUrl(key) {
  if (config.AWS_CLOUDFRONT_BASE_URL) {
    return `${config.AWS_CLOUDFRONT_BASE_URL.replace(/\/+$/, "")}/${key}`;
  }
  return `https://${assertBucket()}.s3.${config.AWS_REGION}.amazonaws.com/${key}`;
}

export async function initiateMultipartUpload({ key, contentType }) {
  const command = new CreateMultipartUploadCommand({
    Bucket: assertBucket(),
    Key: key,
    ContentType: contentType,
  });
  const created = await s3.send(command);
  return { uploadId: created.UploadId, key: created.Key };
}

export async function signMultipartPartUrls({ key, uploadId, partCount, expiresIn }) {
  const urls = [];
  for (let part = 1; part <= partCount; part += 1) {
    const command = new UploadPartCommand({
      Bucket: assertBucket(),
      Key: key,
      UploadId: uploadId,
      PartNumber: part,
    });
    const url = await getSignedUrl(s3, command, { expiresIn });
    urls.push({ partNumber: part, url });
  }
  return urls;
}

export async function completeMultipartUpload({ key, uploadId, parts }) {
  const command = new CompleteMultipartUploadCommand({
    Bucket: assertBucket(),
    Key: key,
    UploadId: uploadId,
    MultipartUpload: {
      Parts: parts.map((part) => ({
        ETag: part.ETag,
        PartNumber: part.PartNumber,
      })),
    },
  });
  return s3.send(command);
}

export async function signOriginalDownloadUrl(key, expiresIn = 90) {
  const command = new GetObjectCommand({
    Bucket: assertBucket(),
    Key: key,
  });
  return getSignedUrl(s3, command, { expiresIn });
}

function streamToBuffer(stream) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    stream.on("data", (chunk) => chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)));
    stream.on("error", reject);
    stream.on("end", () => resolve(Buffer.concat(chunks)));
  });
}

export async function fetchObjectBuffer(key) {
  const command = new GetObjectCommand({
    Bucket: assertBucket(),
    Key: key,
  });
  const result = await s3.send(command);
  if (!result.Body) {
    throw new Error(`S3 object has no body for key: ${key}`);
  }
  const buffer = await streamToBuffer(result.Body);
  return {
    buffer,
    contentType: result.ContentType || "application/octet-stream",
    contentLength: Number(result.ContentLength || buffer.length),
  };
}

export async function uploadVariantObject({
  key,
  body,
  contentType,
  cacheControl = "public, max-age=31536000, immutable",
}) {
  const command = new PutObjectCommand({
    Bucket: assertBucket(),
    Key: key,
    Body: body,
    ContentType: contentType,
    CacheControl: cacheControl,
  });
  await s3.send(command);
}

export async function enqueueUploadJob(payload) {
  if (!config.AWS_SQS_UPLOAD_QUEUE_URL) {
    return { queued: false, reason: "AWS_SQS_UPLOAD_QUEUE_URL is not set" };
  }
  await sqs.send(
    new SendMessageCommand({
      QueueUrl: config.AWS_SQS_UPLOAD_QUEUE_URL,
      MessageBody: JSON.stringify(payload),
    }),
  );
  return { queued: true };
}
