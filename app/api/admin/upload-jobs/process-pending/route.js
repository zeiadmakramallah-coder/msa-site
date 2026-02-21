import { jsonError, jsonOk } from "../../../../../lib/http";
import { requireAdminRequest } from "../../../../../lib/auth";
import { listUploadJobs } from "../../../../../lib/data-store";
import { processUploadJobLocally } from "../../../../../lib/local-upload-processor";

export const dynamic = "force-dynamic";

export async function POST(request) {
  try {
    const admin = await requireAdminRequest(request);
    if (!admin) {
      return jsonError("Unauthorized", 401);
    }

    const body = await request.json().catch(() => ({}));
    const maxToProcess = Math.min(50, Math.max(1, Number(body?.limit || 20)));

    const jobs = await listUploadJobs({ limit: 500 });
    const candidates = jobs.filter((job) => job.status === "PENDING").slice(0, maxToProcess);

    const processed = [];
    const failed = [];

    for (const job of candidates) {
      try {
        const photo = await processUploadJobLocally(job.id);
        processed.push({ jobId: job.id, photoId: photo.id });
      } catch (error) {
        failed.push({
          jobId: job.id,
          error: error.message || "Failed to process job",
        });
      }
    }

    return jsonOk({
      scanned: jobs.length,
      attempted: candidates.length,
      processed,
      failed,
    });
  } catch (error) {
    console.error("POST /api/admin/upload-jobs/process-pending failed", error);
    return jsonError("Failed to process pending jobs", 500);
  }
}
