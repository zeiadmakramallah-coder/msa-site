function encode(obj) {
  return Buffer.from(JSON.stringify(obj), "utf8").toString("base64url");
}

function decode(str) {
  return JSON.parse(Buffer.from(str, "base64url").toString("utf8"));
}

export function makeCursor(payload) {
  return encode(payload);
}

export function readCursor(cursor) {
  if (!cursor) return null;
  try {
    const parsed = decode(cursor);
    if (!parsed || typeof parsed !== "object") {
      return null;
    }
    return parsed;
  } catch (_err) {
    return null;
  }
}

export function clampLimit(limit, min = 1, max = 100, fallback = 20) {
  const numeric = Number(limit);
  if (!Number.isFinite(numeric)) return fallback;
  return Math.min(max, Math.max(min, Math.floor(numeric)));
}
