#!/usr/bin/env node
import crypto from "crypto";
import fs from "fs";
import path from "path";
import dotenv from "dotenv";
import pLimit from "p-limit";
import Papa from "papaparse";

dotenv.config();

function parseArgs(argv) {
  const args = {
    manifest: "",
    api: process.env.IMPORT_API_BASE_URL || process.env.NEXTAUTH_URL || "http://localhost:3000",
    token: process.env.ADMIN_API_TOKEN || "",
    concurrency: Number(process.env.IMPORT_CONCURRENCY || "3"),
    stateFile:
      process.env.IMPORT_STATE_FILE ||
      path.resolve(process.cwd(), ".import-state.json"),
  };

  for (let i = 2; i < argv.length; i += 1) {
    const item = argv[i];
    if (item === "--manifest") args.manifest = argv[++i];
    if (item === "--api") args.api = argv[++i];
    if (item === "--token") args.token = argv[++i];
    if (item === "--concurrency") args.concurrency = Number(argv[++i]);
    if (item === "--state-file") args.stateFile = argv[++i];
  }
  return args;
}

function requireArgs(args) {
  const missing = [];
  if (!args.manifest) missing.push("--manifest");
  if (!args.token) missing.push("--token or ADMIN_API_TOKEN env");
  if (missing.length) {
    throw new Error(`Missing required argument(s): ${missing.join(", ")}`);
  }
}

function parseManifest(filePath) {
  const content = fs.readFileSync(filePath, "utf8");
  if (filePath.endsWith(".json")) {
    const parsed = JSON.parse(content);
    return Array.isArray(parsed) ? parsed : parsed.rows;
  }
  if (filePath.endsWith(".csv")) {
    const result = Papa.parse(content, { header: true, skipEmptyLines: true });
    if (result.errors.length) {
      throw new Error(`CSV parse errors: ${result.errors.map((e) => e.message).join(", ")}`);
    }
    return result.data;
  }
  throw new Error("Manifest must be .json or .csv");
}

function loadState(filePath) {
  if (!fs.existsSync(filePath)) return { rows: {} };
  try {
    return JSON.parse(fs.readFileSync(filePath, "utf8"));
  } catch (_err) {
    return { rows: {} };
  }
}

function saveState(filePath, state) {
  fs.writeFileSync(filePath, JSON.stringify(state, null, 2));
}

async function apiRequest(baseUrl, token, endpoint, options = {}) {
  const response = await fetch(`${baseUrl}${endpoint}`, {
    ...options,
    headers: {
      Authorization: `Bearer ${token}`,
      ...(options.headers || {}),
    },
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(`${endpoint} failed (${response.status}): ${data.error || "Unknown error"}`);
  }
  return data;
}

function guessContentType(filePath) {
  const ext = path.extname(filePath).toLowerCase();
  if (ext === ".jpg" || ext === ".jpeg") return "image/jpeg";
  if (ext === ".png") return "image/png";
  if (ext === ".webp") return "image/webp";
  if (ext === ".heic") return "image/heic";
  return "application/octet-stream";
}

function rowKey(row) {
  return [
    row.event_title,
    row.team_slug,
    row.event_date,
    row.academic_year,
    row.file_path,
  ].join("|");
}

function sha256File(filePath) {
  return new Promise((resolve, reject) => {
    const hash = crypto.createHash("sha256");
    const stream = fs.createReadStream(filePath);
    stream.on("data", (chunk) => hash.update(chunk));
    stream.on("error", reject);
    stream.on("end", () => resolve(hash.digest("hex")));
  });
}

async function uploadFileViaMultipart(baseUrl, token, eventId, absoluteFilePath) {
  const fileStat = fs.statSync(absoluteFilePath);
  const filename = path.basename(absoluteFilePath);
  const contentType = guessContentType(absoluteFilePath);

  const initiated = await apiRequest(
    baseUrl,
    token,
    `/api/admin/events/${eventId}/uploads/initiate`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        filename,
        contentType,
        bytes: fileStat.size,
      }),
    },
  );

  const uploadedParts = [];
  for (const part of initiated.partUrls) {
    const start = (part.partNumber - 1) * initiated.partSize;
    const end = Math.min(fileStat.size, start + initiated.partSize);
    const stream = fs.createReadStream(absoluteFilePath, { start, end: end - 1 });
    const response = await fetch(part.url, {
      method: "PUT",
      body: stream,
      headers: { "Content-Type": contentType },
      duplex: "half",
    });
    if (!response.ok) {
      throw new Error(`Uploading part ${part.partNumber} failed`);
    }
    const eTag = response.headers.get("etag") || response.headers.get("ETag");
    if (!eTag) {
      throw new Error(
        "Missing ETag in upload response. Configure S3 CORS to expose ETag header.",
      );
    }
    uploadedParts.push({
      PartNumber: part.partNumber,
      ETag: eTag,
    });
  }

  await apiRequest(baseUrl, token, `/api/admin/events/${eventId}/uploads/complete`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      key: initiated.key,
      uploadId: initiated.uploadId,
      parts: uploadedParts,
      originalBytes: fileStat.size,
      mimeType: contentType,
    }),
  });
}

async function ensureEvent(baseUrl, token, row) {
  const created = await apiRequest(baseUrl, token, "/api/admin/events", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      title: row.event_title,
      teamSlug: row.team_slug,
      eventDate: row.event_date,
      academicYear: row.academic_year,
    }),
  });
  return created.item.id;
}

async function main() {
  const args = parseArgs(process.argv);
  requireArgs(args);

  const manifestPath = path.resolve(process.cwd(), args.manifest);
  const rows = parseManifest(manifestPath);
  const state = loadState(args.stateFile);
  const limit = pLimit(Math.max(1, args.concurrency));

  let processed = 0;
  let skipped = 0;
  let failed = 0;

  await Promise.all(
    rows.map((row, index) =>
      limit(async () => {
        const key = rowKey(row);
        const absoluteFilePath = path.resolve(process.cwd(), row.file_path);
        if (!fs.existsSync(absoluteFilePath)) {
          console.error(`[row ${index + 1}] Missing file: ${absoluteFilePath}`);
          failed += 1;
          return;
        }

        const checksum = await sha256File(absoluteFilePath);
        if (state.rows[key]?.checksum === checksum && state.rows[key]?.completed) {
          skipped += 1;
          return;
        }

        try {
          const eventId = await ensureEvent(args.api, args.token, row);
          await uploadFileViaMultipart(args.api, args.token, eventId, absoluteFilePath);
          state.rows[key] = {
            checksum,
            completed: true,
            updatedAt: new Date().toISOString(),
          };
          saveState(args.stateFile, state);
          processed += 1;
          console.log(`[row ${index + 1}] Uploaded: ${absoluteFilePath}`);
        } catch (error) {
          state.rows[key] = {
            checksum,
            completed: false,
            error: error.message,
            updatedAt: new Date().toISOString(),
          };
          saveState(args.stateFile, state);
          failed += 1;
          console.error(`[row ${index + 1}] Failed: ${error.message}`);
        }
      }),
    ),
  );

  console.log(
    `Import summary -> processed: ${processed}, skipped: ${skipped}, failed: ${failed}, state: ${args.stateFile}`,
  );
}

main().catch((error) => {
  console.error("Import script failed:", error);
  process.exit(1);
});
