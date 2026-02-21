import { jsonError, jsonOk } from "../../../../../../lib/http";
import { photosQuerySchema } from "../../../../../../lib/validation";
import { makeNextCursor, parseCursorId, toPhotoPayload } from "../../../../../../lib/gallery";
import { findEventBySlug, listPhotosByEventId } from "../../../../../../lib/data-store";

export const dynamic = "force-dynamic";

export async function GET(request, { params }) {
  try {
    const event = await findEventBySlug(params.slug);

    if (!event) {
      return jsonError("Event not found", 404);
    }

    const parsed = photosQuerySchema.safeParse(
      Object.fromEntries(request.nextUrl.searchParams.entries()),
    );
    if (!parsed.success) {
      return jsonError("Invalid query parameters", 400, parsed.error.flatten());
    }

    const input = parsed.data;
    const limit = input.limit ?? 90;
    const cursorId = parseCursorId(input.cursor);

    const photoResult = await listPhotosByEventId({
      eventId: event.id,
      limit,
      cursorId,
    });

    const items = photoResult.items;

    return jsonOk({
      event: {
        ...event,
        eventDate: event.eventDate.toISOString().slice(0, 10),
      },
      items: items.map(toPhotoPayload),
      nextCursor: photoResult.hasMore ? makeNextCursor(items) : null,
    });
  } catch (error) {
    console.error("GET /api/gallery/events/[slug]/photos failed", error);
    return jsonError("Failed to fetch photos", 500);
  }
}
