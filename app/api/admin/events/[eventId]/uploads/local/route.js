import { jsonError, jsonOk } from "../../../../../../../lib/http";
import { requireAdminRequest } from "../../../../../../../lib/auth";
import { createUploadJob, findEventById } from "../../../../../../../lib/data-store";
import { processLocalUploadFile } from "../../../../../../../lib/local-file-upload-processor";

export const dynamic = "force-dynamic";

function pickFileList(formData) {
  const multiple = formData.getAll("files").filter(Boolean);
  if (multiple.length > 0) {
    return multiple;
  }
  const single = formData.get("file");
  return single ? [single] : [];
}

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

    const formData = await request.formData();
    const files = pickFileList(formData);
    if (!files.length) {
      return jsonError("No files uploaded. Use field name `files`.", 400);
    }

    const processed = [];
    const failed = [];

    for (const entry of files) {
      if (!entry || typeof entry.arrayBuffer !== "function") {
        failed.push({ filename: "unknown", error: "Invalid file object" });
        continue;
      }

      const filename = entry.name || "upload.bin";
      const mimeType = entry.type || "application/octet-stream";
      const fileBuffer = Buffer.from(await entry.arrayBuffer());

      const job = await createUploadJob({
        eventId: event.id,
        originalKey: `local-upload://${event.id}/${Date.now()}-${filename}`,
        status: "PENDING",
        metadata: {
          uploadedBy: admin.email,
          filename,
          mimeType,
          originalBytes: fileBuffer.length,
          storageBackend: "local",
        },
      });

      try {
        const photo = await processLocalUploadFile({
          uploadJobId: job.id,
          eventId: event.id,
          filename,
          mimeType,
          fileBuffer,
        });
        processed.push({ filename, photoId: photo.id });
      } catch (error) {
        failed.push({
          filename,
          error: error.message || "Failed to process file",
        });
      }
    }

    if (processed.length === 0) {
      return jsonError("All uploaded files failed to process", 500, { failed });
    }

    return jsonOk({
      processed,
      failed,
    });
  } catch (error) {
    console.error("POST /api/admin/events/[eventId]/uploads/local failed", error);
    return jsonError("Failed to process local uploads", 500);
  }
}
