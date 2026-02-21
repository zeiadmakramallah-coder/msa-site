import { formatISODate, parseISODate } from "./date";
import { makeCursor, readCursor } from "./pagination";

export function eventSortToOrderBy(sort) {
  switch (sort) {
    case "date_asc":
      return [{ eventDate: "asc" }, { id: "asc" }];
    case "title_asc":
      return [{ title: "asc" }, { id: "asc" }];
    case "title_desc":
      return [{ title: "desc" }, { id: "desc" }];
    case "date_desc":
    default:
      return [{ eventDate: "desc" }, { id: "desc" }];
  }
}

export function buildEventsWhere(input) {
  const where = {};

  if (input.q) {
    where.title = { contains: input.q, mode: "insensitive" };
  }

  if (input.team) {
    where.team = { slug: input.team };
  }

  if (input.academicYear) {
    where.academicYear = input.academicYear;
  }

  const fromDate = parseISODate(input.dateFrom || "");
  const toDate = parseISODate(input.dateTo || "");
  if (fromDate || toDate) {
    where.eventDate = {};
    if (fromDate) where.eventDate.gte = fromDate;
    if (toDate) {
      const inclusiveEnd = new Date(toDate);
      inclusiveEnd.setUTCDate(inclusiveEnd.getUTCDate() + 1);
      where.eventDate.lt = inclusiveEnd;
    }
  }

  return where;
}

export function parseCursorId(cursor) {
  const decoded = readCursor(cursor);
  if (!decoded || typeof decoded.id !== "string") return null;
  return decoded.id;
}

export function toEventCard(event) {
  const coverVariants = event.coverPhoto?.variants ?? null;
  return {
    id: event.id,
    slug: event.slug,
    title: event.title,
    eventDate: formatISODate(event.eventDate),
    academicYear: event.academicYear,
    photoCount: event.photoCount,
    createdAt: event.createdAt.toISOString(),
    team: {
      slug: event.team.slug,
      name: event.team.name,
    },
    coverPhoto: coverVariants
      ? {
          id: event.coverPhoto.id,
          blurDataURL: event.coverPhoto.blurDataURL,
          variants: coverVariants,
        }
      : null,
  };
}

export function toPhotoPayload(photo) {
  return {
    id: photo.id,
    width: photo.width,
    height: photo.height,
    blurDataURL: photo.blurDataURL,
    variants: photo.variants,
    createdAt: photo.createdAt.toISOString(),
  };
}

export function makeNextCursor(items) {
  if (!items.length) return null;
  return makeCursor({ id: items[items.length - 1].id });
}
