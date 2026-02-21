import { jsonError, jsonOk } from "../../../../../../../lib/http";
import { requireAdminRequest } from "../../../../../../../lib/auth";
import { completeUploadSchema } from "../../../../../../../lib/validation";
import { completeMultipartUpload, enqueueUploadJob } from "../../../../../../../lib/aws";
import { createUploadJob, findEventById } from "../../../../../../../lib/data-store";
import { processUploadJobLocally } from "../../../../../../../lib/local-upload-processor";
import { env } from "../../../../../../../lib/env";

export const dynamic = "force-dynamic";
const config = env();

export async function POST(request, { params }) {
  try {
    const admin = await requireAdminRequest(request);
    if (!admin) {
      return jsonError("Unauthorized", 401);
    }

    const event = await findEventById(params.eventId);
    if (!event) {
      return jsonError("Event not found", 404);
    }

    const payload = await request.json();
    const parsed = completeUploadSchema.safeParse(payload);
    if (!parsed.success) {
      return jsonError("Invalid payload", 400, parsed.error.flatten());
    }
    const input = parsed.data;

    if (!input.key.includes(`/${event.id}/`)) {
      return jsonError("Upload key does not belong to event", 400);
    }

    await completeMultipartUpload({
      key: input.key,
      uploadId: input.uploadId,
      parts: input.parts.sort((a, b) => a.PartNumber - b.PartNumber),
    });

    const job = await createUploadJob({
      eventId: event.id,
      originalKey: input.key,
      status: "PENDING",
      metadata: {
        checksumSha256: input.checksumSha256 || null,
        width: input.width || null,
        height: input.height || null,
        mimeType: input.mimeType || null,
        originalBytes: input.originalBytes || null,
        uploadedBy: admin.email,
      },
    });

    const queueResult = await enqueueUploadJob({
      jobId: job.id,
      eventId: event.id,
      originalKey: input.key,
    });

    let processedInline = false;
    let processedPhotoId = null;
    let processingError = null;

    const shouldProcessInline = config.PROCESS_UPLOAD_INLINE || !queueResult.queued;
    if (shouldProcessInline) {
      try {
        const photo = await processUploadJobLocally(job.id);
        processedInline = true;
        processedPhotoId = photo.id;
      } catch (error) {
        processingError = error.message || "Failed to process upload locally";
      }
    }

    if (shouldProcessInline && processingError) {
      return jsonError(`Upload saved but processing failed: ${processingError}`, 500, {
        jobId: job.id,
      });
    }

    return jsonOk({
      jobId: job.id,
      status: job.status,
      queued: queueResult.queued,
      queueMessage: queueResult.reason || null,
      processedInline,
      processedPhotoId,
      processingError,
    });
  } catch (error) {
    console.error("POST /api/admin/events/[eventId]/uploads/complete failed", error);
    return jsonError("Failed to finalize upload", 500);
  }
}
