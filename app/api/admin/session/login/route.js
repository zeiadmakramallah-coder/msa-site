import { jsonError, jsonOk } from "../../../../../lib/http";
import {
  applyAdminCookie,
  createSessionToken,
  isAdminEmail,
  verifyAdminPassword,
} from "../../../../../lib/auth";

export const dynamic = "force-dynamic";

export async function POST(request) {
  try {
    const payload = await request.json();
    const email = String(payload?.email || "").trim().toLowerCase();
    const password = String(payload?.password || "");

    if (!isAdminEmail(email)) {
      return jsonError("Email is not authorized for admin access", 401);
    }
    if (!verifyAdminPassword(password)) {
      return jsonError("Invalid admin password", 401);
    }

    const token = createSessionToken(email);
    const response = jsonOk({
      ok: true,
      email,
    });
    return applyAdminCookie(response, token);
  } catch (error) {
    console.error("POST /api/admin/session/login failed", error);
    return jsonError("Failed to login", 500);
  }
}
