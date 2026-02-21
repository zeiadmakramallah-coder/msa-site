import { jsonError, jsonOk } from "../../../../lib/http";
import { requireAdminRequest } from "../../../../lib/auth";
import { env } from "../../../../lib/env";

export const dynamic = "force-dynamic";

export async function GET(request) {
  const admin = await requireAdminRequest(request);
  if (!admin) {
    return jsonError("Unauthorized", 401);
  }

  return jsonOk({
    authenticated: true,
    email: admin.email,
    source: admin.source,
    uploadMode: env().STORAGE_BACKEND === "s3" ? "s3" : "local",
  });
}
