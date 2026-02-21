import { jsonError, jsonOk } from "../../../../lib/http";
import { eventsQuerySchema } from "../../../../lib/validation";
import { makeNextCursor, parseCursorId, toEventCard } from "../../../../lib/gallery";
import { listGalleryEvents } from "../../../../lib/data-store";

export const dynamic = "force-dynamic";

export async function GET(request) {
  try {
    const parsed = eventsQuerySchema.safeParse(
      Object.fromEntries(request.nextUrl.searchParams.entries()),
    );
    if (!parsed.success) {
      return jsonError("Invalid query parameters", 400, parsed.error.flatten());
    }

    const input = parsed.data;
    const limit = input.limit ?? 20;
    const cursorId = parseCursorId(input.cursor);

    const eventsResult = await listGalleryEvents({
      filters: input,
      limit,
      cursorId,
    });

    const items = eventsResult.items;

    return jsonOk({
      items: items.map(toEventCard),
      nextCursor: eventsResult.hasMore ? makeNextCursor(items) : null,
    });
  } catch (error) {
    console.error("GET /api/gallery/events failed", error);
    return jsonError("Failed to fetch events", 500);
  }
}
