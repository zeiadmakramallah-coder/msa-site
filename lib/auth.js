import crypto from "crypto";
import { NextResponse } from "next/server";
import { env, isProduction } from "./env";

const config = env();
const COOKIE_NAME = "msa_admin_session";
const SESSION_TTL_SECONDS = 7 * 24 * 60 * 60;

const ADMIN_ALLOWLIST = config.ADMIN_EMAIL_ALLOWLIST.split(",")
  .map((email) => email.trim().toLowerCase())
  .filter(Boolean);

function sessionSecret() {
  return config.NEXTAUTH_SECRET || "local-dev-secret";
}

function sign(value) {
  return crypto.createHmac("sha256", sessionSecret()).update(value).digest("hex");
}

function encodePayload(payload) {
  const json = JSON.stringify(payload);
  return Buffer.from(json, "utf8").toString("base64url");
}

function decodePayload(encoded) {
  const json = Buffer.from(encoded, "base64url").toString("utf8");
  return JSON.parse(json);
}

function parseCookieHeader(cookieHeader) {
  if (!cookieHeader) return {};
  return cookieHeader.split(";").reduce((acc, chunk) => {
    const [key, ...rest] = chunk.trim().split("=");
    if (!key) return acc;
    acc[key] = decodeURIComponent(rest.join("=") || "");
    return acc;
  }, {});
}

export function isAdminEmail(email) {
  if (!email) return false;
  return ADMIN_ALLOWLIST.includes(email.toLowerCase());
}

export function verifyAdminPassword(password) {
  if (!password) return false;
  if (config.ADMIN_LOGIN_PASSWORD) {
    return password === config.ADMIN_LOGIN_PASSWORD;
  }
  return password === config.ADMIN_API_TOKEN;
}

export function createSessionToken(email) {
  const payload = {
    email: email.toLowerCase(),
    exp: Math.floor(Date.now() / 1000) + SESSION_TTL_SECONDS,
  };
  const encoded = encodePayload(payload);
  const signature = sign(encoded);
  return `${encoded}.${signature}`;
}

export function verifySessionToken(token) {
  if (!token || !token.includes(".")) return null;
  const [encoded, signature] = token.split(".", 2);
  if (!encoded || !signature) return null;
  if (sign(encoded) !== signature) return null;

  try {
    const payload = decodePayload(encoded);
    if (!payload?.email || !payload?.exp) return null;
    if (payload.exp < Math.floor(Date.now() / 1000)) return null;
    if (!isAdminEmail(payload.email)) return null;
    return { email: payload.email };
  } catch (_err) {
    return null;
  }
}

export function applyAdminCookie(response, token) {
  response.cookies.set({
    name: COOKIE_NAME,
    value: token,
    httpOnly: true,
    secure: isProduction(),
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_TTL_SECONDS,
  });
  return response;
}

export function clearAdminCookie(response) {
  response.cookies.set({
    name: COOKIE_NAME,
    value: "",
    httpOnly: true,
    secure: isProduction(),
    sameSite: "lax",
    path: "/",
    expires: new Date(0),
  });
  return response;
}

export function readAdminSessionFromRequest(request) {
  const authHeader = request.headers.get("authorization");
  if (authHeader?.startsWith("Bearer ")) {
    const token = authHeader.slice(7).trim();
    if (token && token === config.ADMIN_API_TOKEN) {
      return { source: "token", email: "service-token@local" };
    }
  }

  const cookies = parseCookieHeader(request.headers.get("cookie"));
  const session = verifySessionToken(cookies[COOKIE_NAME]);
  if (!session) return null;
  return { source: "cookie", email: session.email };
}

export async function requireAdminRequest(request) {
  return readAdminSessionFromRequest(request);
}

export function unauthorizedJson(message = "Unauthorized") {
  return NextResponse.json({ error: message }, { status: 401 });
}
