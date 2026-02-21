import fs from "fs/promises";
import path from "path";

const LOCAL_INPUT_PATH = path.join(process.cwd(), ".data", "gallery.json");
const REPO_INPUT_PATH = path.join(process.cwd(), "data", "gallery-public.json");
const OUTPUT_PATH = path.join(process.cwd(), "public", "gallery-data.json");

function normalizeArray(value) {
  return Array.isArray(value) ? value : [];
}

function sanitizeStore(rawStore) {
  const teams = normalizeArray(rawStore.teams).map((team) => ({
    id: String(team.id || ""),
    slug: String(team.slug || ""),
    name: String(team.name || ""),
    isActive: team.isActive !== false,
  }));

  const events = normalizeArray(rawStore.events).map((event) => ({
    id: String(event.id || ""),
    slug: String(event.slug || ""),
    title: String(event.title || ""),
    teamId: String(event.teamId || ""),
    eventDate: String(event.eventDate || ""),
    academicYear: String(event.academicYear || ""),
    coverPhotoId: event.coverPhotoId ? String(event.coverPhotoId) : null,
    photoCount: Number(event.photoCount || 0),
    createdAt: String(event.createdAt || ""),
  }));

  const photos = normalizeArray(rawStore.photos).map((photo) => ({
    id: String(photo.id || ""),
    eventId: String(photo.eventId || ""),
    width: Number(photo.width || 0),
    height: Number(photo.height || 0),
    blurDataURL: typeof photo.blurDataURL === "string" ? photo.blurDataURL : "",
    variants: typeof photo.variants === "object" && photo.variants
      ? {
          thumb320: photo.variants.thumb320 || null,
          grid640: photo.variants.grid640 || null,
          lightbox1280: photo.variants.lightbox1280 || null,
          download2048: photo.variants.download2048 || null,
        }
      : {},
    originalKey: typeof photo.originalKey === "string" ? photo.originalKey : "",
    createdAt: String(photo.createdAt || ""),
  }));

  return { teams, events, photos };
}

async function readStore() {
  for (const sourcePath of [LOCAL_INPUT_PATH, REPO_INPUT_PATH]) {
    try {
      const raw = await fs.readFile(sourcePath, "utf8");
      return JSON.parse(raw);
    } catch (_err) {
      // Try next source.
    }
  }
  return { teams: [], events: [], photos: [] };
}

async function main() {
  const rawStore = await readStore();
  const staticStore = sanitizeStore(rawStore);
  await fs.mkdir(path.dirname(OUTPUT_PATH), { recursive: true });
  await fs.writeFile(OUTPUT_PATH, JSON.stringify(staticStore, null, 2), "utf8");
  console.log(`Wrote ${OUTPUT_PATH}`);
}

main().catch((error) => {
  console.error("Failed to generate static gallery data", error);
  process.exitCode = 1;
});
