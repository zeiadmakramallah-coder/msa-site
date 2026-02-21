import crypto from "crypto";
import fs from "fs/promises";
import path from "path";
import { parseISODate } from "./date";

// File-backed data adapter used when running without Postgres.
// Future migration path: swap these exports to a Prisma-backed adapter.

const DATA_DIR = path.join(process.cwd(), ".data");
const DATA_FILE = path.join(DATA_DIR, "gallery.json");

const DEFAULT_TEAMS = [
  { slug: "academic-aid", name: "Academic Aid" },
  { slug: "events", name: "Events" },
  { slug: "treasury", name: "Treasury" },
  { slug: "media", name: "Media" },
  { slug: "community-outreach", name: "Community Outreach" },
];

let writeChain = Promise.resolve();

function nowIso() {
  return new Date().toISOString();
}

function dayStartIso(value) {
  const date = typeof value === "string" ? parseISODate(value) : value;
  if (!date) return null;
  return `${date.toISOString().slice(0, 10)}T00:00:00.000Z`;
}

function uuid() {
  if (crypto.randomUUID) return crypto.randomUUID();
  return crypto.createHash("sha256").update(`${Date.now()}-${Math.random()}`).digest("hex");
}

function normalizeStore(store) {
  return {
    teams: Array.isArray(store.teams) ? store.teams : [],
    events: Array.isArray(store.events) ? store.events : [],
    photos: Array.isArray(store.photos) ? store.photos : [],
    uploadJobs: Array.isArray(store.uploadJobs) ? store.uploadJobs : [],
    originalDownloadAudits: Array.isArray(store.originalDownloadAudits)
      ? store.originalDownloadAudits
      : [],
  };
}

async function ensureStoreFile() {
  await fs.mkdir(DATA_DIR, { recursive: true });
  try {
    await fs.access(DATA_FILE);
  } catch (_err) {
    const createdAt = nowIso();
    const initialStore = {
      teams: DEFAULT_TEAMS.map((team) => ({
        id: uuid(),
        slug: team.slug,
        name: team.name,
        isActive: true,
        createdAt,
        updatedAt: createdAt,
      })),
      events: [],
      photos: [],
      uploadJobs: [],
      originalDownloadAudits: [],
    };
    await fs.writeFile(DATA_FILE, JSON.stringify(initialStore, null, 2), "utf8");
  }
}

async function readStore() {
  await ensureStoreFile();
  const raw = await fs.readFile(DATA_FILE, "utf8");
  return normalizeStore(JSON.parse(raw));
}

async function writeStore(store) {
  await fs.writeFile(DATA_FILE, JSON.stringify(store, null, 2), "utf8");
}

function withWriteLock(task) {
  const run = () => task();
  const pending = writeChain.then(run, run);
  writeChain = pending.then(
    () => undefined,
    () => undefined,
  );
  return pending;
}

function toEventView(event, store, withCover = true) {
  const team = store.teams.find((item) => item.id === event.teamId) || null;
  const coverPhoto =
    withCover && event.coverPhotoId
      ? store.photos.find((photo) => photo.id === event.coverPhotoId) || null
      : null;

  return {
    ...event,
    eventDate: new Date(event.eventDate),
    createdAt: new Date(event.createdAt),
    updatedAt: new Date(event.updatedAt),
    team: team
      ? {
          slug: team.slug,
          name: team.name,
        }
      : {
          slug: "unknown",
          name: "Unknown",
        },
    coverPhoto: coverPhoto
      ? {
          id: coverPhoto.id,
          blurDataURL: coverPhoto.blurDataURL,
          variants: coverPhoto.variants,
        }
      : null,
  };
}

function toPhotoView(photo) {
  return {
    ...photo,
    originalBytes: Number(photo.originalBytes),
    createdAt: new Date(photo.createdAt),
    updatedAt: new Date(photo.updatedAt),
  };
}

function eventMatchesFilters(event, store, input) {
  const team = store.teams.find((item) => item.id === event.teamId);
  const title = event.title.toLowerCase();

  if (input.q && !title.includes(input.q.toLowerCase())) return false;
  if (input.team && team?.slug !== input.team) return false;
  if (input.academicYear && event.academicYear !== input.academicYear) return false;

  const eventDate = new Date(event.eventDate);
  if (input.dateFrom) {
    const from = parseISODate(input.dateFrom);
    if (from && eventDate < from) return false;
  }
  if (input.dateTo) {
    const to = parseISODate(input.dateTo);
    if (to) {
      const inclusive = new Date(to);
      inclusive.setUTCDate(inclusive.getUTCDate() + 1);
      if (eventDate >= inclusive) return false;
    }
  }

  return true;
}

function sortEvents(events, sort) {
  const list = [...events];
  list.sort((a, b) => {
    if (sort === "date_asc") {
      if (a.eventDate !== b.eventDate) return a.eventDate < b.eventDate ? -1 : 1;
      return a.id < b.id ? -1 : 1;
    }
    if (sort === "title_asc") {
      const cmp = a.title.localeCompare(b.title);
      if (cmp !== 0) return cmp;
      return a.id < b.id ? -1 : 1;
    }
    if (sort === "title_desc") {
      const cmp = b.title.localeCompare(a.title);
      if (cmp !== 0) return cmp;
      return b.id < a.id ? -1 : 1;
    }
    if (a.eventDate !== b.eventDate) return a.eventDate > b.eventDate ? -1 : 1;
    return a.id > b.id ? -1 : 1;
  });
  return list;
}

function sortPhotos(photos) {
  const list = [...photos];
  list.sort((a, b) => {
    if (a.createdAt !== b.createdAt) return a.createdAt < b.createdAt ? -1 : 1;
    return a.id < b.id ? -1 : 1;
  });
  return list;
}

function paginateByCursor(items, cursorId, limit) {
  let start = 0;
  if (cursorId) {
    const index = items.findIndex((item) => item.id === cursorId);
    if (index >= 0) start = index + 1;
  }
  const sliced = items.slice(start, start + limit + 1);
  const hasMore = sliced.length > limit;
  return {
    items: hasMore ? sliced.slice(0, limit) : sliced,
    hasMore,
  };
}

export async function listActiveTeams() {
  const store = await readStore();
  return store.teams
    .filter((team) => team.isActive)
    .sort((a, b) => a.name.localeCompare(b.name))
    .map((team) => ({ slug: team.slug, name: team.name }));
}

export async function listActiveTeamsWithIds() {
  const store = await readStore();
  return store.teams
    .filter((team) => team.isActive)
    .sort((a, b) => a.name.localeCompare(b.name))
    .map((team) => ({ ...team }));
}

export async function listAcademicYears() {
  const store = await readStore();
  const years = new Set(store.events.map((event) => event.academicYear));
  return [...years].sort((a, b) => b.localeCompare(a));
}

export async function listGalleryEvents({ filters, limit, cursorId }) {
  const store = await readStore();
  const matched = store.events.filter((event) => eventMatchesFilters(event, store, filters));
  const sorted = sortEvents(matched, filters.sort);
  const paged = paginateByCursor(sorted, cursorId, limit);
  return {
    items: paged.items.map((event) => toEventView(event, store, true)),
    hasMore: paged.hasMore,
  };
}

export async function listEventSlugsStartingWith(prefix) {
  const store = await readStore();
  return store.events
    .filter((event) => event.slug.startsWith(prefix))
    .map((event) => event.slug);
}

export async function findEventBySlug(slug) {
  const store = await readStore();
  const event = store.events.find((item) => item.slug === slug);
  if (!event) return null;
  return toEventView(event, store, false);
}

export async function findEventById(id) {
  const store = await readStore();
  const event = store.events.find((item) => item.id === id);
  if (!event) return null;
  return toEventView(event, store, true);
}

export async function listPhotosByEventId({ eventId, limit, cursorId }) {
  const store = await readStore();
  const sorted = sortPhotos(store.photos.filter((photo) => photo.eventId === eventId));
  const paged = paginateByCursor(sorted, cursorId, limit);
  return {
    items: paged.items.map(toPhotoView),
    hasMore: paged.hasMore,
  };
}

export async function findPhotoById(photoId) {
  const store = await readStore();
  const photo = store.photos.find((item) => item.id === photoId);
  if (!photo) return null;
  return toPhotoView(photo);
}

export async function findPhotoByOriginalKey(originalKey) {
  const store = await readStore();
  const photo = store.photos.find((item) => item.originalKey === originalKey);
  if (!photo) return null;
  return toPhotoView(photo);
}

export async function createOriginalDownloadAudit({ photoId, ipHash, userAgentHash, expiresAt }) {
  return withWriteLock(async () => {
    const store = await readStore();
    const audit = {
      id: uuid(),
      photoId,
      ipHash,
      userAgentHash,
      issuedAt: nowIso(),
      expiresAt: expiresAt.toISOString(),
    };
    store.originalDownloadAudits.push(audit);
    await writeStore(store);
    return audit;
  });
}

export async function listAdminEvents(limit = 50) {
  const store = await readStore();
  const sorted = sortEvents(store.events, "date_desc").slice(0, limit);
  return sorted.map((event) => toEventView(event, store, true));
}

export async function findTeamBySlug(slug) {
  const store = await readStore();
  const team = store.teams.find((item) => item.slug === slug);
  return team ? { ...team } : null;
}

export async function findEventByIdentity({ title, teamId, eventDate, academicYear }) {
  const store = await readStore();
  const iso = dayStartIso(eventDate);
  const event = store.events.find(
    (item) =>
      item.title === title &&
      item.teamId === teamId &&
      item.academicYear === academicYear &&
      item.eventDate === iso,
  );
  return event ? toEventView(event, store, true) : null;
}

export async function createEvent({ slug, title, teamId, eventDate, academicYear }) {
  return withWriteLock(async () => {
    const store = await readStore();
    const now = nowIso();
    const created = {
      id: uuid(),
      slug,
      title,
      teamId,
      eventDate: dayStartIso(eventDate),
      academicYear,
      coverPhotoId: null,
      photoCount: 0,
      createdAt: now,
      updatedAt: now,
    };
    store.events.push(created);
    await writeStore(store);
    return toEventView(created, store, true);
  });
}

export async function updateEvent(eventId, patch) {
  return withWriteLock(async () => {
    const store = await readStore();
    const event = store.events.find((item) => item.id === eventId);
    if (!event) return null;

    if (patch.title !== undefined) event.title = patch.title;
    if (patch.academicYear !== undefined) event.academicYear = patch.academicYear;
    if (patch.teamId !== undefined) event.teamId = patch.teamId;
    if (patch.coverPhotoId !== undefined) event.coverPhotoId = patch.coverPhotoId;
    if (patch.eventDate !== undefined) {
      event.eventDate = dayStartIso(patch.eventDate);
    }
    event.updatedAt = nowIso();

    await writeStore(store);
    return toEventView(event, store, true);
  });
}

export async function createUploadJob({
  eventId,
  originalKey,
  status = "PENDING",
  metadata = null,
  error = null,
}) {
  return withWriteLock(async () => {
    const store = await readStore();
    const now = nowIso();
    const created = {
      id: uuid(),
      eventId,
      originalKey,
      status,
      metadata,
      error,
      createdAt: now,
      updatedAt: now,
    };
    store.uploadJobs.push(created);
    await writeStore(store);
    return {
      ...created,
      createdAt: new Date(created.createdAt),
      updatedAt: new Date(created.updatedAt),
    };
  });
}

export async function findUploadJobById(jobId) {
  const store = await readStore();
  const job = store.uploadJobs.find((item) => item.id === jobId);
  if (!job) return null;
  return {
    ...job,
    createdAt: new Date(job.createdAt),
    updatedAt: new Date(job.updatedAt),
  };
}

export async function updateUploadJob(jobId, patch) {
  return withWriteLock(async () => {
    const store = await readStore();
    const job = store.uploadJobs.find((item) => item.id === jobId);
    if (!job) return null;

    if (patch.status !== undefined) job.status = patch.status;
    if (patch.error !== undefined) job.error = patch.error;
    if (patch.metadata !== undefined) job.metadata = patch.metadata;
    job.updatedAt = nowIso();

    await writeStore(store);
    return {
      ...job,
      createdAt: new Date(job.createdAt),
      updatedAt: new Date(job.updatedAt),
    };
  });
}

export async function createPhotoForEvent({
  id,
  eventId,
  originalKey,
  width,
  height,
  mimeType,
  originalBytes,
  checksumSha256,
  blurDataURL,
  variants,
}) {
  return withWriteLock(async () => {
    const store = await readStore();
    const event = store.events.find((item) => item.id === eventId);
    if (!event) {
      throw new Error("Event not found while creating photo");
    }

    const existing = store.photos.find((item) => item.originalKey === originalKey);
    if (existing) {
      return toPhotoView(existing);
    }

    const now = nowIso();
    const photo = {
      id: id || uuid(),
      eventId,
      originalKey,
      width,
      height,
      mimeType,
      originalBytes,
      checksumSha256,
      blurDataURL: blurDataURL || null,
      variants,
      createdAt: now,
      updatedAt: now,
    };

    store.photos.push(photo);
    event.photoCount = Number(event.photoCount || 0) + 1;
    if (!event.coverPhotoId) {
      event.coverPhotoId = photo.id;
    }
    event.updatedAt = now;

    await writeStore(store);
    return toPhotoView(photo);
  });
}

export async function listUploadJobs({ eventId, limit = 100 } = {}) {
  const store = await readStore();
  const filtered = eventId
    ? store.uploadJobs.filter((job) => job.eventId === eventId)
    : [...store.uploadJobs];

  filtered.sort((a, b) => (a.createdAt > b.createdAt ? -1 : 1));

  return filtered.slice(0, limit).map((job) => {
    const event = store.events.find((item) => item.id === job.eventId);
    return {
      ...job,
      createdAt: new Date(job.createdAt),
      updatedAt: new Date(job.updatedAt),
      event: event
        ? {
            id: event.id,
            slug: event.slug,
            title: event.title,
          }
        : {
            id: job.eventId,
            slug: "unknown",
            title: "Unknown Event",
          },
    };
  });
}
