"use client";

import Link from "next/link";
import { useVirtualizer } from "@tanstack/react-virtual";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

function chunkPhotos(photos, columns) {
  const rows = [];
  for (let i = 0; i < photos.length; i += columns) {
    const slice = photos.slice(i, i + columns).map((photo, idx) => ({
      photo,
      index: i + idx,
    }));
    rows.push(slice);
  }
  return rows;
}

function photoUrl(photo) {
  return (
    photo.variants.grid640 ||
    photo.variants.lightbox1280 ||
    photo.variants.thumb320 ||
    null
  );
}

function lightboxUrl(photo) {
  return (
    photo.variants.lightbox1280 ||
    photo.variants.download2048 ||
    photo.variants.grid640 ||
    null
  );
}

export default function EventPhotoBrowser({ slug }) {
  const [eventMeta, setEventMeta] = useState(null);
  const [photos, setPhotos] = useState([]);
  const [nextCursor, setNextCursor] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [error, setError] = useState("");
  const [columns, setColumns] = useState(4);
  const [activeIndex, setActiveIndex] = useState(null);
  const [downloadState, setDownloadState] = useState({ loading: false, error: "" });
  const requestIdRef = useRef(0);
  const scrollRef = useRef(null);

  const rows = useMemo(() => chunkPhotos(photos, columns), [photos, columns]);

  const virtualizer = useVirtualizer({
    count: rows.length,
    getScrollElement: () => scrollRef.current,
    estimateSize: () => 280,
    overscan: 4,
  });

  const fetchPhotos = useCallback(
    async ({ cursor = null, reset = false } = {}) => {
      const requestId = ++requestIdRef.current;
      setError("");
      if (reset) {
        setIsLoading(true);
      } else {
        setIsLoadingMore(true);
      }

      try {
        const params = new URLSearchParams();
        params.set("limit", "120");
        if (cursor) params.set("cursor", cursor);
        const response = await fetch(
          `/api/gallery/events/${encodeURIComponent(slug)}/photos?${params.toString()}`,
          { cache: "no-store" },
        );
        const data = await response.json();
        if (!response.ok) {
          throw new Error(data.error || "Failed to fetch event photos");
        }
        if (requestId !== requestIdRef.current) return;

        setEventMeta(data.event);
        setPhotos((prev) => (reset ? data.items : [...prev, ...data.items]));
        setNextCursor(data.nextCursor || null);
      } catch (err) {
        if (requestId !== requestIdRef.current) return;
        setError(err.message || "Failed to load photos");
      } finally {
        if (requestId === requestIdRef.current) {
          setIsLoading(false);
          setIsLoadingMore(false);
        }
      }
    },
    [slug],
  );

  useEffect(() => {
    fetchPhotos({ reset: true });
  }, [fetchPhotos]);

  useEffect(() => {
    function updateColumns() {
      const width = scrollRef.current?.clientWidth || window.innerWidth;
      if (width < 620) setColumns(2);
      else if (width < 900) setColumns(3);
      else if (width < 1200) setColumns(4);
      else setColumns(5);
    }
    updateColumns();
    window.addEventListener("resize", updateColumns);
    return () => window.removeEventListener("resize", updateColumns);
  }, []);

  useEffect(() => {
    const virtualItems = virtualizer.getVirtualItems();
    const last = virtualItems[virtualItems.length - 1];
    if (!last) return;
    if (last.index >= rows.length - 2 && nextCursor && !isLoadingMore && !isLoading) {
      fetchPhotos({ cursor: nextCursor, reset: false });
    }
  }, [rows.length, nextCursor, isLoadingMore, isLoading, fetchPhotos, virtualizer]);

  useEffect(() => {
    function onKeyDown(event) {
      if (activeIndex === null) return;
      if (event.key === "Escape") setActiveIndex(null);
      if (event.key === "ArrowRight") {
        setActiveIndex((prev) => {
          if (prev === null) return prev;
          return (prev + 1) % photos.length;
        });
      }
      if (event.key === "ArrowLeft") {
        setActiveIndex((prev) => {
          if (prev === null) return prev;
          return (prev - 1 + photos.length) % photos.length;
        });
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [activeIndex, photos.length]);

  const activePhoto = activeIndex === null ? null : photos[activeIndex];

  async function downloadOriginal(photoId) {
    setDownloadState({ loading: true, error: "" });
    try {
      const response = await fetch(`/api/gallery/photos/${photoId}/original-link`);
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || "Download link request failed");
      }
      window.open(data.url, "_blank", "noopener,noreferrer");
    } catch (err) {
      setDownloadState({ loading: false, error: err.message || "Failed to download original" });
      return;
    }
    setDownloadState({ loading: false, error: "" });
  }

  return (
    <main className="photo-browser-shell">
      <div className="photo-browser-header">
        <Link href="/gallery" className="back-link">
          Back to gallery
        </Link>
        <h1>{eventMeta?.title || "Event Photos"}</h1>
        <p>
          {eventMeta
            ? `${eventMeta.team.name} • ${eventMeta.eventDate} • ${eventMeta.academicYear}`
            : "Loading event information..."}
        </p>
      </div>

      {error ? <p className="gallery-error">{error}</p> : null}

      <div ref={scrollRef} className="photo-scroll-region">
        <div
          style={{
            height: `${virtualizer.getTotalSize()}px`,
            position: "relative",
          }}
        >
          {virtualizer.getVirtualItems().map((row) => (
            <div
              key={row.key}
              style={{
                position: "absolute",
                top: 0,
                left: 0,
                width: "100%",
                transform: `translateY(${row.start}px)`,
                height: `${row.size}px`,
                padding: "8px 0",
              }}
            >
              <div
                className="photo-grid-row"
                style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}
              >
                {rows[row.index]?.map(({ photo, index }) => {
                  const src = photoUrl(photo);
                  return (
                    <button
                      key={photo.id}
                      type="button"
                      className="photo-tile"
                      onClick={() => setActiveIndex(index)}
                    >
                      {src ? (
                        <img
                          src={src}
                          alt={`Photo ${index + 1}`}
                          loading="lazy"
                          style={{ aspectRatio: `${photo.width} / ${photo.height}` }}
                        />
                      ) : (
                        <span>No preview available</span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
        {isLoading || isLoadingMore ? <p className="gallery-status">Loading photos...</p> : null}
      </div>

      {activePhoto ? (
        <div className="lightbox-overlay" role="dialog" aria-modal="true">
          <div className="lightbox-panel">
            <button
              type="button"
              className="lightbox-close"
              onClick={() => setActiveIndex(null)}
              aria-label="Close lightbox"
            >
              Close
            </button>
            <img src={lightboxUrl(activePhoto)} alt={`Photo ${activeIndex + 1}`} />
            <div className="lightbox-actions">
              <button
                type="button"
                onClick={() =>
                  setActiveIndex((prev) => (prev === null ? prev : (prev - 1 + photos.length) % photos.length))
                }
              >
                Previous
              </button>
              <button
                type="button"
                onClick={() =>
                  setActiveIndex((prev) => (prev === null ? prev : (prev + 1) % photos.length))
                }
              >
                Next
              </button>
              <button
                type="button"
                onClick={() => downloadOriginal(activePhoto.id)}
                disabled={downloadState.loading}
              >
                {downloadState.loading ? "Preparing..." : "Download original"}
              </button>
            </div>
            {downloadState.error ? <p className="gallery-error">{downloadState.error}</p> : null}
          </div>
        </div>
      ) : null}
    </main>
  );
}
