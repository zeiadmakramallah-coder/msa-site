import crypto from "crypto";

export function sha256(input) {
  return crypto.createHash("sha256").update(input).digest("hex");
}

export function hashOptional(input) {
  if (!input) return "unknown";
  return sha256(input);
}
