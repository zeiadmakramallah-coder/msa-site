"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

function formatDate(value) {
  const date = new Date(`${value}T00:00:00`);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString();
}

function eventCardImage(event) {
  if (!event.coverPhoto?.variants) return null;
  return (
    event.coverPhoto.variants.grid640 ||
    event.coverPhoto.variants.lightbox1280 ||
    event.coverPhoto.variants.thumb320 ||
    null
  );
}

function buildQuery(filters, cursor = null) {
  const params = new URLSearchParams();
  params.set("limit", "18");
  if (filters.q) params.set("q", filters.q);
  if (filters.team) params.set("team", filters.team);
  if (filters.academicYear) params.set("academicYear", filters.academicYear);
  if (filters.dateFrom) params.set("dateFrom", filters.dateFrom);
  if (filters.dateTo) params.set("dateTo", filters.dateTo);
  if (filters.sort) params.set("sort", filters.sort);
  if (cursor) params.set("cursor", cursor);
  return params.toString();
}

export default function GalleryPageClient() {
  const [filters, setFilters] = useState({
    q: "",
    team: "",
    academicYear: "",
    dateFrom: "",
    dateTo: "",
    sort: "date_desc",
  });
  const [filterOptions, setFilterOptions] = useState({
    teams: [],
    academicYears: [],
    sorts: [
      { value: "date_desc", label: "Date (newest first)" },
      { value: "date_asc", label: "Date (oldest first)" },
      { value: "title_asc", label: "Title (A-Z)" },
      { value: "title_desc", label: "Title (Z-A)" },
    ],
  });
  const [events, setEvents] = useState([]);
  const [nextCursor, setNextCursor] = useState(null);
  const [isLoadingInitial, setIsLoadingInitial] = useState(true);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [error, setError] = useState("");
  const sentinelRef = useRef(null);
  const requestIdRef = useRef(0);

  const filtersKey = useMemo(() => JSON.stringify(filters), [filters]);

  const fetchEvents = useCallback(async ({ cursor = null, reset = false } = {}) => {
    const currentRequest = ++requestIdRef.current;
    if (reset) {
      setIsLoadingInitial(true);
    } else {
      setIsLoadingMore(true);
    }
    setError("");

    try {
      const query = buildQuery(filters, cursor);
      const response = await fetch(`/api/gallery/events?${query}`, { cache: "no-store" });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || "Failed to load events");
      }
      if (currentRequest !== requestIdRef.current) {
        return;
      }

      setEvents((prev) => (reset ? data.items : [...prev, ...data.items]));
      setNextCursor(data.nextCursor || null);
    } catch (err) {
      if (currentRequest !== requestIdRef.current) {
        return;
      }
      setError(err.message || "Failed to load events");
    } finally {
      if (currentRequest === requestIdRef.current) {
        setIsLoadingInitial(false);
        setIsLoadingMore(false);
      }
    }
  }, [filters]);

  useEffect(() => {
    let active = true;
    async function loadFilterOptions() {
      try {
        const response = await fetch("/api/gallery/filters", { cache: "no-store" });
        const data = await response.json();
        if (active && response.ok) {
          setFilterOptions(data);
        }
      } catch (_err) {
        // Filter options failure should not block gallery rendering.
      }
    }
    loadFilterOptions();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    fetchEvents({ reset: true });
  }, [filtersKey, fetchEvents]);

  useEffect(() => {
    const node = sentinelRef.current;
    if (!node) return undefined;

    const observer = new IntersectionObserver(
      (entries) => {
        const first = entries[0];
        if (!first?.isIntersecting) return;
        if (!nextCursor || isLoadingMore || isLoadingInitial) return;
        fetchEvents({ cursor: nextCursor, reset: false });
      },
      { rootMargin: "500px 0px" },
    );

    observer.observe(node);
    return () => observer.disconnect();
  }, [nextCursor, isLoadingMore, isLoadingInitial, fetchEvents]);

  return (
    <main className="gallery-shell">
      <header className="gallery-header">
        <p className="gallery-kicker">MSA Archive</p>
        <h1>Photo Gallery</h1>
        <p className="gallery-intro">
          Explore events by team, date, and academic year. Open any event to browse all
          photos with fast infinite loading.
        </p>
      </header>

      <section className="gallery-filter-bar" aria-label="Gallery filters">
        <label>
          Search title
          <input
            type="search"
            value={filters.q}
            onChange={(event) => setFilters((prev) => ({ ...prev, q: event.target.value }))}
            placeholder="e.g. One Size Fails Most"
          />
        </label>

        <label>
          Team
          <select
            value={filters.team}
            onChange={(event) => setFilters((prev) => ({ ...prev, team: event.target.value }))}
          >
            <option value="">All teams</option>
            {filterOptions.teams.map((team) => (
              <option key={team.slug} value={team.slug}>
                {team.name}
              </option>
            ))}
          </select>
        </label>

        <label>
          Academic year
          <select
            value={filters.academicYear}
            onChange={(event) =>
              setFilters((prev) => ({ ...prev, academicYear: event.target.value }))
            }
          >
            <option value="">All years</option>
            {filterOptions.academicYears.map((year) => (
              <option key={year} value={year}>
                {year}
              </option>
            ))}
          </select>
        </label>

        <label>
          Date from
          <input
            type="date"
            value={filters.dateFrom}
            onChange={(event) =>
              setFilters((prev) => ({ ...prev, dateFrom: event.target.value }))
            }
          />
        </label>

        <label>
          Date to
          <input
            type="date"
            value={filters.dateTo}
            onChange={(event) =>
              setFilters((prev) => ({ ...prev, dateTo: event.target.value }))
            }
          />
        </label>

        <label>
          Sort
          <select
            value={filters.sort}
            onChange={(event) => setFilters((prev) => ({ ...prev, sort: event.target.value }))}
          >
            {filterOptions.sorts.map((sort) => (
              <option key={sort.value} value={sort.value}>
                {sort.label}
              </option>
            ))}
          </select>
        </label>

        <button
          type="button"
          className="gallery-reset"
          onClick={() =>
            setFilters({
              q: "",
              team: "",
              academicYear: "",
              dateFrom: "",
              dateTo: "",
              sort: "date_desc",
            })
          }
        >
          Reset filters
        </button>
      </section>

      {error ? <p className="gallery-error">{error}</p> : null}

      <section className="event-grid" aria-label="Events">
        {events.map((event) => {
          const cover = eventCardImage(event);
          return (
            <Link key={event.id} href={`/gallery/${event.slug}`} className="event-card">
              <div className="event-cover">
                {cover ? <img src={cover} alt={event.title} loading="lazy" /> : <div />}
              </div>
              <div className="event-meta">
                <h2>{event.title}</h2>
                <p>{event.team.name}</p>
                <p>{formatDate(event.eventDate)}</p>
                <p>{event.academicYear}</p>
                <p>{event.photoCount} photos</p>
              </div>
            </Link>
          );
        })}
      </section>

      {isLoadingInitial ? <p className="gallery-status">Loading events...</p> : null}
      {!isLoadingInitial && events.length === 0 ? (
        <p className="gallery-status">No events match your current filters.</p>
      ) : null}
      {isLoadingMore ? <p className="gallery-status">Loading more events...</p> : null}
      <div ref={sentinelRef} className="gallery-sentinel" aria-hidden="true" />
    </main>
  );
}
