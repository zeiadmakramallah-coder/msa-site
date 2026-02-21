import { jsonError, jsonOk } from "../../../../../lib/http";
import { eventPatchSchema } from "../../../../../lib/validation";
import { parseISODate } from "../../../../../lib/date";
import { requireAdminRequest } from "../../../../../lib/auth";
import {
  findEventById,
  findPhotoById,
  findTeamBySlug,
  updateEvent,
} from "../../../../../lib/data-store";

export const dynamic = "force-dynamic";

function serializeEvent(event) {
  return {
    id: event.id,
    slug: event.slug,
    title: event.title,
    eventDate: event.eventDate.toISOString().slice(0, 10),
    academicYear: event.academicYear,
    photoCount: event.photoCount,
    coverPhotoId: event.coverPhotoId,
    team: event.team,
    createdAt: event.createdAt.toISOString(),
    updatedAt: event.updatedAt.toISOString(),
  };
}

export async function PATCH(request, { params }) {
  try {
    const admin = await requireAdminRequest(request);
    if (!admin) {
      return jsonError("Unauthorized", 401);
    }

    const payload = await request.json();
    const parsed = eventPatchSchema.safeParse(payload);
    if (!parsed.success) {
      return jsonError("Invalid payload", 400, parsed.error.flatten());
    }

    const current = await findEventById(params.eventId);
    if (!current) {
      return jsonError("Event not found", 404);
    }

    const patch = parsed.data;
    const data = {};

    if (patch.title) data.title = patch.title;
    if (patch.academicYear) data.academicYear = patch.academicYear;

    if (patch.eventDate) {
      const parsedDate = parseISODate(patch.eventDate);
      if (!parsedDate) {
        return jsonError("Invalid eventDate", 400);
      }
      data.eventDate = parsedDate;
    }

    if (patch.teamSlug) {
      const team = await findTeamBySlug(patch.teamSlug);
      if (!team || !team.isActive) {
        return jsonError("Unknown or inactive team", 400);
      }
      data.teamId = team.id;
    }

    if (Object.prototype.hasOwnProperty.call(patch, "coverPhotoId")) {
      if (patch.coverPhotoId === null) {
        data.coverPhotoId = null;
      } else {
        const photo = await findPhotoById(patch.coverPhotoId);
        if (!photo || photo.eventId !== current.id) {
          return jsonError("coverPhotoId must belong to this event", 400);
        }
        data.coverPhotoId = patch.coverPhotoId;
      }
    }

    const updated = await updateEvent(current.id, data);
    if (!updated) {
      return jsonError("Event not found", 404);
    }

    return jsonOk({ item: serializeEvent(updated) });
  } catch (error) {
    console.error("PATCH /api/admin/events/[eventId] failed", error);
    return jsonError("Failed to update event", 500);
  }
}
