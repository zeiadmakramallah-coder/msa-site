import { jsonOk } from "../../../../../lib/http";
import { clearAdminCookie } from "../../../../../lib/auth";

export const dynamic = "force-dynamic";

export async function POST() {
  const response = jsonOk({ ok: true });
  return clearAdminCookie(response);
}
