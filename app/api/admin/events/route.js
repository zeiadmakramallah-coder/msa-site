import { jsonError, jsonOk } from "../../../../lib/http";
import { eventCreateSchema } from "../../../../lib/validation";
import { parseISODate } from "../../../../lib/date";
import { uniqueEventSlug } from "../../../../lib/slug";
import { requireAdminRequest } from "../../../../lib/auth";
import {
  createEvent,
  findEventByIdentity,
  findTeamBySlug,
  listAdminEvents,
  listEventSlugsStartingWith,
} from "../../../../lib/data-store";

export const dynamic = "force-dynamic";

function serializeEvent(event) {
  return {
    id: event.id,
    slug: event.slug,
    title: event.title,
    eventDate: event.eventDate.toISOString().slice(0, 10),
    academicYear: event.academicYear,
    photoCount: event.photoCount,
    team: event.team,
    coverPhotoId: event.coverPhotoId,
    createdAt: event.createdAt.toISOString(),
    updatedAt: event.updatedAt.toISOString(),
  };
}

export async function GET(request) {
  try {
    const admin = await requireAdminRequest(request);
    if (!admin) {
      return jsonError("Unauthorized", 401);
    }

    const limit = Math.min(
      100,
      Math.max(1, Number(request.nextUrl.searchParams.get("limit") || "50")),
    );

    const events = await listAdminEvents(limit);

    return jsonOk({ items: events.map(serializeEvent) });
  } catch (error) {
    console.error("GET /api/admin/events failed", error);
    return jsonError("Failed to list events", 500);
  }
}

export async function POST(request) {
  try {
    const admin = await requireAdminRequest(request);
    if (!admin) {
      return jsonError("Unauthorized", 401);
    }

    const payload = await request.json();
    const parsed = eventCreateSchema.safeParse(payload);
    if (!parsed.success) {
      return jsonError("Invalid payload", 400, parsed.error.flatten());
    }

    const input = parsed.data;
    const team = await findTeamBySlug(input.teamSlug);
    if (!team || !team.isActive) {
      return jsonError("Unknown or inactive team", 400);
    }

    const eventDate = parseISODate(input.eventDate);
    if (!eventDate) {
      return jsonError("Invalid eventDate", 400);
    }

    const existing = await findEventByIdentity({
      title: input.title,
      teamId: team.id,
      eventDate,
      academicYear: input.academicYear,
    });

    if (existing) {
      return jsonOk({ item: serializeEvent(existing), created: false });
    }

    const slug = await uniqueEventSlug({ listEventSlugsStartingWith }, input.title, eventDate);
    const created = await createEvent({
      slug,
      title: input.title,
      teamId: team.id,
      eventDate,
      academicYear: input.academicYear,
    });

    return jsonOk({ item: serializeEvent(created), created: true }, { status: 201 });
  } catch (error) {
    console.error("POST /api/admin/events failed", error);
    return jsonError("Failed to create event", 500);
  }
}
