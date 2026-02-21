export function parseISODate(value) {
  if (typeof value !== "string") return null;
  const iso = value.trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return null;
  const parsed = new Date(`${iso}T00:00:00.000Z`);
  if (Number.isNaN(parsed.getTime())) return null;
  return parsed;
}

export function formatISODate(date) {
  return date.toISOString().slice(0, 10);
}

export function academicYearPattern(value) {
  return /^\d{4}-\d{4}$/.test(value);
}
