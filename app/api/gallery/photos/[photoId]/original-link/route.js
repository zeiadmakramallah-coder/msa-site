import { jsonError, jsonOk } from "../../../../../../lib/http";
import { rateLimitDownloads } from "../../../../../../lib/rate-limit";
import { hashOptional } from "../../../../../../lib/hash";
import { signOriginalDownloadUrl } from "../../../../../../lib/aws";
import { createOriginalDownloadAudit, findPhotoById } from "../../../../../../lib/data-store";
import { localKeyToUrl } from "../../../../../../lib/local-storage";

export const dynamic = "force-dynamic";

function clientIp(request) {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0].trim();
  return request.headers.get("x-real-ip") || "unknown";
}

export async function GET(request, { params }) {
  try {
    const ip = clientIp(request);
    const limit = await rateLimitDownloads(ip);
    if (!limit.success) {
      return jsonError("Rate limit exceeded. Please try again soon.", 429);
    }

    const photo = await findPhotoById(params.photoId);
    if (!photo) {
      return jsonError("Photo not found", 404);
    }

    const ttlSeconds = 90;
    const localUrl = localKeyToUrl(photo.originalKey);
    const url = localUrl || (await signOriginalDownloadUrl(photo.originalKey, ttlSeconds));
    const expiresAt = new Date(Date.now() + ttlSeconds * 1000);

    await createOriginalDownloadAudit({
      photoId: photo.id,
      ipHash: hashOptional(ip),
      userAgentHash: hashOptional(request.headers.get("user-agent") || ""),
      expiresAt,
    });

    return jsonOk({
      url,
      expiresAt: expiresAt.toISOString(),
      remaining: limit.remaining,
    });
  } catch (error) {
    console.error("GET /api/gallery/photos/[photoId]/original-link failed", error);
    return jsonError("Failed to create signed download link", 500);
  }
}
