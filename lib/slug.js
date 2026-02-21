export function slugify(value) {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
}

export async function uniqueEventSlug(dataStore, title, eventDate) {
  const date =
    typeof eventDate === "string" ? eventDate : eventDate.toISOString().slice(0, 10);
  const base = slugify(`${title}-${date}`) || `event-${date}`;

  const existing = await dataStore.listEventSlugsStartingWith(base);
  const existingSet = new Set(existing);

  if (!existingSet.has(base)) {
    return base;
  }

  let suffix = 2;
  while (existingSet.has(`${base}-${suffix}`)) {
    suffix += 1;
  }
  return `${base}-${suffix}`;
}
