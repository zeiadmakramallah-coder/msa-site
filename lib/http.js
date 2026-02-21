import { NextResponse } from "next/server";
import { ZodError } from "zod";

export function jsonOk(data, init = {}) {
  return NextResponse.json(data, init);
}

export function jsonError(message, status = 400, details = undefined) {
  return NextResponse.json(
    {
      error: message,
      ...(details ? { details } : {}),
    },
    { status },
  );
}

export function parseJsonSafe(value) {
  try {
    return JSON.parse(value);
  } catch (_err) {
    return null;
  }
}

export function extractZodMessage(error) {
  if (!(error instanceof ZodError)) return null;
  return error.issues.map((issue) => issue.message).join("; ");
}
