"use client";

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";

async function requestJson(url, options = {}) {
  const response = await fetch(url, options);
  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.error || "Request failed");
  }
  return data;
}

function defaultImportManifest() {
  return JSON.stringify(
    [
      {
        event_title: "Sample Event",
        team_slug: "events",
        event_date: "2026-01-29",
        academic_year: "2025-2026",
        file_path: "/path/to/photo.jpg",
      },
    ],
    null,
    2,
  );
}

export default function AdminGalleryClient() {
  const router = useRouter();
  const [adminEmail, setAdminEmail] = useState("");
  const [uploadMode, setUploadMode] = useState("local");
  const [filters, setFilters] = useState({ teams: [] });
  const [events, setEvents] = useState([]);
  const [jobs, setJobs] = useState([]);
  const [selectedEventId, setSelectedEventId] = useState("");
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const [uploading, setUploading] = useState(false);
  const [newEvent, setNewEvent] = useState({
    title: "",
    teamSlug: "",
    eventDate: "",
    academicYear: "",
  });
  const [importPayload, setImportPayload] = useState(defaultImportManifest());

  const selectedEvent = useMemo(
    () => events.find((event) => event.id === selectedEventId) || null,
    [events, selectedEventId],
  );

  async function loadSession() {
    const response = await fetch("/api/admin/session", { cache: "no-store" });
    if (!response.ok) {
      router.replace("/login?callbackUrl=/admin/gallery");
      return null;
    }
    const session = await response.json();
    setAdminEmail(session.email || "");
    setUploadMode(session.uploadMode || "local");
    return session;
  }

  async function refreshDashboard() {
    setError("");
    try {
      const [filterRes, eventRes, jobRes] = await Promise.all([
        requestJson("/api/gallery/filters"),
        requestJson("/api/admin/events?limit=100"),
        requestJson("/api/admin/upload-jobs"),
      ]);
      setFilters(filterRes);
      setEvents(eventRes.items || []);
      setJobs(jobRes.items || []);
      if (!selectedEventId && eventRes.items?.length) {
        setSelectedEventId(eventRes.items[0].id);
      }
    } catch (err) {
      setError(err.message || "Failed to load admin dashboard");
    }
  }

  useEffect(() => {
    let mounted = true;
    (async () => {
      const session = await loadSession();
      if (!session || !mounted) return;
      await refreshDashboard();
    })();
    return () => {
      mounted = false;
    };
  }, []);

  async function logout() {
    await fetch("/api/admin/session/logout", { method: "POST" });
    router.replace("/login");
  }

  async function createEvent(event) {
    event.preventDefault();
    setStatus("Creating event...");
    setError("");
    try {
      await requestJson("/api/admin/events", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(newEvent),
      });
      setNewEvent({ title: "", teamSlug: "", eventDate: "", academicYear: "" });
      setStatus("Event saved.");
      await refreshDashboard();
    } catch (err) {
      setError(err.message || "Failed to create event");
      setStatus("");
    }
  }

  async function patchEvent(eventId, payload) {
    setStatus("Updating event...");
    setError("");
    try {
      await requestJson(`/api/admin/events/${eventId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      setStatus("Event updated.");
      await refreshDashboard();
    } catch (err) {
      setError(err.message || "Failed to update event");
      setStatus("");
    }
  }

  async function uploadFiles(inputFiles) {
    if (!selectedEventId) {
      setError("Select an event before uploading.");
      return;
    }
    if (!inputFiles.length) return;

    setUploading(true);
    setStatus(`Uploading ${inputFiles.length} file(s)...`);
    setError("");

    try {
      if (uploadMode === "local") {
        const formData = new FormData();
        for (const file of Array.from(inputFiles)) {
          formData.append("files", file, file.name);
        }
        const result = await requestJson(`/api/admin/events/${selectedEventId}/uploads/local`, {
          method: "POST",
          body: formData,
        });
        const failedCount = result.failed?.length || 0;
        setStatus(
          failedCount
            ? `Uploaded ${result.processed.length} file(s), ${failedCount} failed.`
            : `Uploaded ${result.processed.length} file(s).`,
        );
        await refreshDashboard();
        return;
      }

      for (const file of Array.from(inputFiles)) {
        const initiate = await requestJson(
          `/api/admin/events/${selectedEventId}/uploads/initiate`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              filename: file.name,
              contentType: file.type || "application/octet-stream",
              bytes: file.size,
            }),
          },
        );

        const uploadedParts = [];
        for (const part of initiate.partUrls) {
          const start = (part.partNumber - 1) * initiate.partSize;
          const end = Math.min(file.size, start + initiate.partSize);
          const body = file.slice(start, end);
          const uploadRes = await fetch(part.url, {
            method: "PUT",
            body,
            headers: {
              "Content-Type": file.type || "application/octet-stream",
            },
          });
          if (!uploadRes.ok) {
            throw new Error(`Failed uploading part ${part.partNumber} for ${file.name}`);
          }
          const eTag = uploadRes.headers.get("etag") || uploadRes.headers.get("ETag");
          if (!eTag) {
            throw new Error(
              "Missing ETag in S3 upload response. Ensure bucket CORS exposes the ETag header.",
            );
          }
          uploadedParts.push({
            PartNumber: part.partNumber,
            ETag: eTag,
          });
        }

        await requestJson(`/api/admin/events/${selectedEventId}/uploads/complete`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            key: initiate.key,
            uploadId: initiate.uploadId,
            parts: uploadedParts,
            originalBytes: file.size,
            mimeType: file.type || "application/octet-stream",
          }),
        });
      }

      setStatus("Uploads submitted for processing.");
      await refreshDashboard();
    } catch (err) {
      setError(err.message || "Upload failed");
      setStatus("");
    } finally {
      setUploading(false);
    }
  }

  async function runImport() {
    setStatus("Submitting import manifest...");
    setError("");
    try {
      const parsed = JSON.parse(importPayload);
      const rows = Array.isArray(parsed) ? parsed : parsed.rows;
      const response = await requestJson("/api/admin/import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rows }),
      });
      setStatus(
        `Import queued. Batch: ${response.batchId}. Rows queued: ${response.queuedRows}/${response.totalRows}`,
      );
      await refreshDashboard();
    } catch (err) {
      setError(err.message || "Import manifest failed");
      setStatus("");
    }
  }

  async function processPendingJobs() {
    setStatus("Processing pending upload jobs...");
    setError("");
    try {
      const result = await requestJson("/api/admin/upload-jobs/process-pending", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ limit: 20 }),
      });
      setStatus(
        `Pending jobs processed: ${result.processed.length}/${result.attempted}. Failed: ${result.failed.length}.`,
      );
      await refreshDashboard();
    } catch (err) {
      setError(err.message || "Failed to process pending jobs");
      setStatus("");
    }
  }

  return (
    <main className="admin-shell">
      <header className="admin-header">
        <div>
          <p className="gallery-kicker">Admin Console</p>
          <h1>Gallery Management</h1>
          <p>{adminEmail}</p>
          <p>Upload mode: {uploadMode === "s3" ? "S3 multipart" : "Local filesystem"}</p>
        </div>
        <button type="button" onClick={logout}>
          Sign out
        </button>
      </header>

      {status ? <p className="gallery-status">{status}</p> : null}
      {error ? <p className="gallery-error">{error}</p> : null}

      <section className="admin-grid">
        <article className="admin-card">
          <h2>Create Event</h2>
          <form onSubmit={createEvent} className="admin-form">
            <label>
              Title
              <input
                value={newEvent.title}
                onChange={(event) =>
                  setNewEvent((prev) => ({ ...prev, title: event.target.value }))
                }
                required
              />
            </label>
            <label>
              Team
              <select
                value={newEvent.teamSlug}
                onChange={(event) =>
                  setNewEvent((prev) => ({ ...prev, teamSlug: event.target.value }))
                }
                required
              >
                <option value="">Select team</option>
                {filters.teams.map((team) => (
                  <option key={team.slug} value={team.slug}>
                    {team.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Event date
              <input
                type="date"
                value={newEvent.eventDate}
                onChange={(event) =>
                  setNewEvent((prev) => ({ ...prev, eventDate: event.target.value }))
                }
                required
              />
            </label>
            <label>
              Academic year
              <input
                placeholder="2025-2026"
                value={newEvent.academicYear}
                onChange={(event) =>
                  setNewEvent((prev) => ({ ...prev, academicYear: event.target.value }))
                }
                required
              />
            </label>
            <button type="submit">Save event</button>
          </form>
        </article>

        <article className="admin-card">
          <h2>Upload Photos</h2>
          <label>
            Event
            <select
              value={selectedEventId}
              onChange={(event) => setSelectedEventId(event.target.value)}
            >
              <option value="">Select event</option>
              {events.map((event) => (
                <option key={event.id} value={event.id}>
                  {event.title} ({event.eventDate})
                </option>
              ))}
            </select>
          </label>
          <label>
            Photo files
            <input
              type="file"
              accept="image/*"
              multiple
              disabled={!selectedEventId || uploading}
              onChange={(event) => uploadFiles(event.target.files || [])}
            />
          </label>
          {selectedEvent ? (
            <p>
              Selected event: <strong>{selectedEvent.title}</strong> ({selectedEvent.photoCount} photos)
            </p>
          ) : null}
        </article>
      </section>

      <section className="admin-card">
        <h2>Update Event Metadata</h2>
        <div className="admin-events-list">
          {events.map((event) => (
            <div key={event.id} className="admin-event-row">
              <div>
                <strong>{event.title}</strong>
                <p>
                  {event.team.name} • {event.eventDate} • {event.academicYear}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  const title = window.prompt("New title", event.title);
                  if (!title || title === event.title) return;
                  patchEvent(event.id, { title });
                }}
              >
                Rename
              </button>
            </div>
          ))}
        </div>
      </section>

      <section className="admin-card">
        <h2>Bulk Import Manifest</h2>
        <p>Paste JSON array or object with `rows` following the manifest format.</p>
        <textarea
          value={importPayload}
          onChange={(event) => setImportPayload(event.target.value)}
          rows={10}
        />
        <button type="button" onClick={runImport}>
          Queue import
        </button>
      </section>

      <section className="admin-card">
        <h2>Recent Upload Jobs</h2>
        <div className="admin-actions-row">
          <button type="button" onClick={refreshDashboard}>
            Refresh
          </button>
          <button type="button" onClick={processPendingJobs}>
            Process pending locally
          </button>
        </div>
        <div className="admin-jobs">
          {jobs.map((job) => (
            <div key={job.id} className="admin-job-row">
              <p>
                <strong>{job.status}</strong> - {job.event.title}
              </p>
              <p>{job.originalKey}</p>
              {job.error ? <p className="gallery-error">{job.error}</p> : null}
            </div>
          ))}
          {!jobs.length ? <p>No upload jobs yet.</p> : null}
        </div>
      </section>
    </main>
  );
}
