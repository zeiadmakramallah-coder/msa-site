const STATIC_SORTS = [
  { value: "date_desc", label: "Date (newest first)" },
  { value: "date_asc", label: "Date (oldest first)" },
  { value: "title_asc", label: "Title (A-Z)" },
  { value: "title_desc", label: "Title (Z-A)" },
];

const STATIC_MODE = process.env.NEXT_PUBLIC_STATIC_EXPORT === "true";
const BASE_PATH = (process.env.NEXT_PUBLIC_BASE_PATH || "").replace(/\/$/, "");

let staticIndexPromise = null;

function withBasePath(value) {
  if (typeof value !== "string" || !value.startsWith("/")) return value;
  if (!BASE_PATH) return value;
  if (value === BASE_PATH || value.startsWith(`${BASE_PATH}/`)) return value;
  return `${BASE_PATH}${value}`;
}

function toIsoDate(value) {
  if (!value) return "";
  return String(value).slice(0, 10);
}

function normalizeVariants(variants) {
  if (!variants || typeof variants !== "object") return {};
  return Object.fromEntries(
    Object.entries(variants)
      .filter(([, value]) => typeof value === "string" && value.length > 0)
      .map(([key, value]) => [key, withBasePath(value)]),
  );
}

function eventDateKey(event) {
  return toIsoDate(event.eventDate);
}

function compareEvents(a, b, sort) {
  if (sort === "date_asc") {
    if (eventDateKey(a) !== eventDateKey(b)) {
      return eventDateKey(a) < eventDateKey(b) ? -1 : 1;
    }
    return a.id.localeCompare(b.id);
  }
  if (sort === "title_asc") {
    const cmp = a.title.localeCompare(b.title);
    if (cmp !== 0) return cmp;
    return a.id.localeCompare(b.id);
  }
  if (sort === "title_desc") {
    const cmp = b.title.localeCompare(a.title);
    if (cmp !== 0) return cmp;
    return b.id.localeCompare(a.id);
  }

  if (eventDateKey(a) !== eventDateKey(b)) {
    return eventDateKey(a) > eventDateKey(b) ? -1 : 1;
  }
  return b.id.localeCompare(a.id);
}

function paginateByCursor(items, cursor, limit) {
  let start = 0;
  if (cursor) {
    const index = items.findIndex((item) => item.id === cursor);
    if (index >= 0) start = index + 1;
  }
  const sliced = items.slice(start, start + limit + 1);
  const hasMore = sliced.length > limit;
  return {
    items: hasMore ? sliced.slice(0, limit) : sliced,
    nextCursor: hasMore ? sliced[limit - 1].id : null,
  };
}

function localKeyToPublicUrl(originalKey) {
  if (typeof originalKey !== "string" || !originalKey.startsWith("local://")) return null;
  const path = `/${originalKey.slice("local://".length)}`;
  return withBasePath(path);
}

function eventMatchesFilters(event, team, filters) {
  if (filters.q && !event.title.toLowerCase().includes(filters.q.toLowerCase())) return false;
  if (filters.team && team?.slug !== filters.team) return false;
  if (filters.academicYear && event.academicYear !== filters.academicYear) return false;

  const day = eventDateKey(event);
  if (filters.dateFrom && day < filters.dateFrom) return false;
  if (filters.dateTo && day > filters.dateTo) return false;

  return true;
}

function toEventCard(event, teamsById, photosById) {
  const team = teamsById.get(event.teamId);
  const coverPhoto = event.coverPhotoId ? photosById.get(event.coverPhotoId) : null;
  const coverVariants = normalizeVariants(coverPhoto?.variants);
  return {
    id: event.id,
    slug: event.slug,
    title: event.title,
    eventDate: eventDateKey(event),
    academicYear: event.academicYear,
    photoCount: Number(event.photoCount || 0),
    createdAt: String(event.createdAt || ""),
    team: {
      slug: team?.slug || "unknown",
      name: team?.name || "Unknown",
    },
    coverPhoto: Object.keys(coverVariants).length
      ? {
          id: coverPhoto.id,
          blurDataURL: coverPhoto.blurDataURL || "",
          variants: coverVariants,
        }
      : null,
  };
}

function toPhotoPayload(photo) {
  return {
    id: photo.id,
    width: Number(photo.width || 0),
    height: Number(photo.height || 0),
    blurDataURL: photo.blurDataURL || "",
    variants: normalizeVariants(photo.variants),
    createdAt: String(photo.createdAt || ""),
  };
}

async function fetchJson(pathname, options = {}) {
  const response = await fetch(withBasePath(pathname), options);
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.error || "Request failed");
  }
  return data;
}

async function loadStaticIndex() {
  if (!staticIndexPromise) {
    staticIndexPromise = fetchJson("/gallery-data.json", { cache: "force-cache" }).then((data) => {
      const teams = Array.isArray(data.teams) ? data.teams : [];
      const events = Array.isArray(data.events) ? data.events : [];
      const photos = Array.isArray(data.photos) ? data.photos : [];
      const teamsById = new Map(teams.map((team) => [team.id, team]));
      const photosById = new Map(photos.map((photo) => [photo.id, photo]));
      return { teams, events, photos, teamsById, photosById };
    });
  }
  return staticIndexPromise;
}

function eventsQueryString(filters, cursor = null, limit = 18) {
  const params = new URLSearchParams();
  params.set("limit", String(limit));
  if (filters.q) params.set("q", filters.q);
  if (filters.team) params.set("team", filters.team);
  if (filters.academicYear) params.set("academicYear", filters.academicYear);
  if (filters.dateFrom) params.set("dateFrom", filters.dateFrom);
  if (filters.dateTo) params.set("dateTo", filters.dateTo);
  if (filters.sort) params.set("sort", filters.sort);
  if (cursor) params.set("cursor", cursor);
  return params.toString();
}

export function isStaticGalleryMode() {
  return STATIC_MODE;
}

export async function getGalleryFilters() {
  if (!STATIC_MODE) {
    return fetchJson("/api/gallery/filters", { cache: "no-store" });
  }

  const { teams, events } = await loadStaticIndex();
  const activeTeams = teams
    .filter((team) => team.isActive !== false)
    .map((team) => ({ slug: team.slug, name: team.name }))
    .sort((a, b) => a.name.localeCompare(b.name));

  const years = [...new Set(events.map((event) => event.academicYear).filter(Boolean))].sort(
    (a, b) => b.localeCompare(a),
  );

  return {
    teams: activeTeams,
    academicYears: years,
    sorts: STATIC_SORTS,
  };
}

export async function getGalleryEvents({ filters, cursor = null, limit = 18 }) {
  if (!STATIC_MODE) {
    return fetchJson(`/api/gallery/events?${eventsQueryString(filters, cursor, limit)}`, {
      cache: "no-store",
    });
  }

  const { events, teamsById, photosById } = await loadStaticIndex();
  const filtered = events.filter((event) =>
    eventMatchesFilters(event, teamsById.get(event.teamId), filters),
  );
  const sorted = [...filtered].sort((a, b) => compareEvents(a, b, filters.sort || "date_desc"));
  const paged = paginateByCursor(sorted, cursor, limit);

  return {
    items: paged.items.map((event) => toEventCard(event, teamsById, photosById)),
    nextCursor: paged.nextCursor,
  };
}

export async function getEventPhotos({ slug, cursor = null, limit = 120 }) {
  if (!STATIC_MODE) {
    const params = new URLSearchParams();
    params.set("limit", String(limit));
    if (cursor) params.set("cursor", cursor);
    return fetchJson(`/api/gallery/events/${encodeURIComponent(slug)}/photos?${params.toString()}`, {
      cache: "no-store",
    });
  }

  const { events, photos, teamsById } = await loadStaticIndex();
  const event = events.find((item) => item.slug === slug);
  if (!event) {
    throw new Error("Event not found");
  }

  const sortedPhotos = photos
    .filter((photo) => photo.eventId === event.id)
    .sort((a, b) => {
      if (String(a.createdAt) !== String(b.createdAt)) {
        return String(a.createdAt) < String(b.createdAt) ? -1 : 1;
      }
      return a.id.localeCompare(b.id);
    });

  const paged = paginateByCursor(sortedPhotos, cursor, limit);
  const team = teamsById.get(event.teamId);

  return {
    event: {
      id: event.id,
      slug: event.slug,
      title: event.title,
      eventDate: eventDateKey(event),
      academicYear: event.academicYear,
      team: {
        slug: team?.slug || "unknown",
        name: team?.name || "Unknown",
      },
    },
    items: paged.items.map(toPhotoPayload),
    nextCursor: paged.nextCursor,
  };
}

export async function getOriginalPhotoLink(photoId) {
  if (!STATIC_MODE) {
    return fetchJson(`/api/gallery/photos/${encodeURIComponent(photoId)}/original-link`);
  }

  const { photos } = await loadStaticIndex();
  const photo = photos.find((item) => item.id === photoId);
  if (!photo) {
    throw new Error("Photo not found");
  }

  const variants = normalizeVariants(photo.variants);
  const url =
    localKeyToPublicUrl(photo.originalKey) ||
    variants.download2048 ||
    variants.lightbox1280 ||
    variants.grid640 ||
    variants.thumb320;

  if (!url) {
    throw new Error("Download is unavailable for this photo");
  }

  return {
    url,
    expiresAt: null,
    remaining: null,
  };
}
