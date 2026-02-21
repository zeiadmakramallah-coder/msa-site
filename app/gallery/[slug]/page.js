import EventPhotoBrowser from "../../../components/gallery/event-photo-browser";
import fs from "fs/promises";
import path from "path";

export const metadata = {
  title: "Event Photos | MSA",
  description: "Browse photos from a single MSA event.",
};

export async function generateStaticParams() {
  if (process.env.NEXT_PUBLIC_STATIC_EXPORT !== "true") {
    return [];
  }

  const inputPaths = [
    path.join(process.cwd(), ".data", "gallery.json"),
    path.join(process.cwd(), "data", "gallery-public.json"),
  ];

  for (const dataPath of inputPaths) {
    try {
      const raw = await fs.readFile(dataPath, "utf8");
      const store = JSON.parse(raw);
      const events = Array.isArray(store.events) ? store.events : [];
      return events
        .filter((event) => typeof event.slug === "string" && event.slug.length > 0)
        .map((event) => ({ slug: event.slug }));
    } catch (_error) {
      // Try next source.
    }
  }

  return [];
}

export default function EventPhotosPage({ params }) {
  return <EventPhotoBrowser slug={params.slug} />;
}
