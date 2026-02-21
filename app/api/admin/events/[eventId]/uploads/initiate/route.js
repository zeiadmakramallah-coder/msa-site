import { jsonError, jsonOk } from "../../../../../../../lib/http";
import { requireAdminRequest } from "../../../../../../../lib/auth";
import { initiateUploadSchema } from "../../../../../../../lib/validation";
import {
  initiateMultipartUpload,
  makeOriginalObjectKey,
  signMultipartPartUrls,
} from "../../../../../../../lib/aws";
import { bytesToPartConfig } from "../../../../../../../lib/uploads";
import { findEventById } from "../../../../../../../lib/data-store";

export const dynamic = "force-dynamic";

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
    const parsed = initiateUploadSchema.safeParse(payload);
    if (!parsed.success) {
      return jsonError("Invalid payload", 400, parsed.error.flatten());
    }

    const input = parsed.data;
    const { partCount, partSize } = bytesToPartConfig(input.bytes, input.partSize);
    const key = makeOriginalObjectKey(event.id, input.filename);

    const initiated = await initiateMultipartUpload({
      key,
      contentType: input.contentType,
    });

    if (!initiated.uploadId) {
      return jsonError("Failed to start multipart upload", 500);
    }

    const expiresIn = 15 * 60;
    const partUrls = await signMultipartPartUrls({
      key: initiated.key,
      uploadId: initiated.uploadId,
      partCount,
      expiresIn,
    });

    return jsonOk({
      uploadId: initiated.uploadId,
      key: initiated.key,
      partSize,
      partCount,
      partUrls,
      expiresIn,
    });
  } catch (error) {
    console.error("POST /api/admin/events/[eventId]/uploads/initiate failed", error);
    return jsonError("Failed to initiate upload", 500);
  }
}
