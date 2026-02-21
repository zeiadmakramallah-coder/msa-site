import EventPhotoBrowser from "../../../components/gallery/event-photo-browser";

export const metadata = {
  title: "Event Photos | MSA",
  description: "Browse photos from a single MSA event.",
};

export default function EventPhotosPage({ params }) {
  return <EventPhotoBrowser slug={params.slug} />;
}
