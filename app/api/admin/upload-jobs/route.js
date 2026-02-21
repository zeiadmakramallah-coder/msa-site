import { jsonError, jsonOk } from "../../../../lib/http";
import { requireAdminRequest } from "../../../../lib/auth";
import { listUploadJobs } from "../../../../lib/data-store";

export const dynamic = "force-dynamic";

export async function GET(request) {
  try {
    const admin = await requireAdminRequest(request);
    if (!admin) {
      return jsonError("Unauthorized", 401);
    }

    const eventId = request.nextUrl.searchParams.get("eventId") || undefined;
    const jobs = await listUploadJobs({ eventId, limit: 100 });

    return jsonOk({
      items: jobs.map((job) => ({
        id: job.id,
        status: job.status,
        originalKey: job.originalKey,
        error: job.error,
        metadata: job.metadata,
        createdAt: job.createdAt.toISOString(),
        updatedAt: job.updatedAt.toISOString(),
        event: job.event,
      })),
    });
  } catch (error) {
    console.error("GET /api/admin/upload-jobs failed", error);
    return jsonError("Failed to fetch upload jobs", 500);
  }
}
