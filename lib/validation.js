import { z } from "zod";
import { academicYearPattern, parseISODate } from "./date";

const dateInput = z
  .string()
  .trim()
  .refine((value) => parseISODate(value) !== null, "Invalid YYYY-MM-DD date");

const academicYearInput = z
  .string()
  .trim()
  .refine((value) => academicYearPattern(value), "Academic year must be YYYY-YYYY");

export const eventCreateSchema = z.object({
  title: z.string().trim().min(2).max(160),
  teamSlug: z.string().trim().min(2).max(80),
  eventDate: dateInput,
  academicYear: academicYearInput,
});

export const eventPatchSchema = z
  .object({
    title: z.string().trim().min(2).max(160).optional(),
    teamSlug: z.string().trim().min(2).max(80).optional(),
    eventDate: dateInput.optional(),
    academicYear: academicYearInput.optional(),
    coverPhotoId: z.string().trim().min(2).max(64).nullable().optional(),
  })
  .refine((value) => Object.keys(value).length > 0, "No fields provided");

export const initiateUploadSchema = z.object({
  filename: z.string().trim().min(1).max(220),
  contentType: z.string().trim().min(3).max(120),
  bytes: z.number().int().positive(),
  partSize: z.number().int().min(5 * 1024 * 1024).max(128 * 1024 * 1024).optional(),
});

export const completeUploadSchema = z.object({
  key: z.string().trim().min(5),
  uploadId: z.string().trim().min(5),
  parts: z.array(
    z.object({
      ETag: z.string().trim().min(2),
      PartNumber: z.number().int().positive(),
    }),
  ),
  checksumSha256: z.string().trim().min(10).optional(),
  width: z.number().int().positive().optional(),
  height: z.number().int().positive().optional(),
  mimeType: z.string().trim().min(3).max(120).optional(),
  originalBytes: z.number().int().positive().optional(),
});

export const importRowSchema = z.object({
  event_title: z.string().trim().min(2).max(160),
  team_slug: z.string().trim().min(2).max(80),
  event_date: dateInput,
  academic_year: academicYearInput,
  file_path: z.string().trim().min(1).max(1200),
});

export const importPayloadSchema = z.object({
  rows: z.array(importRowSchema).min(1).max(10000),
});

export const sortValues = ["date_desc", "date_asc", "title_asc", "title_desc"];

export const eventsQuerySchema = z.object({
  cursor: z.string().trim().optional(),
  limit: z.coerce.number().int().min(1).max(60).optional(),
  q: z.string().trim().max(100).optional(),
  team: z.string().trim().max(80).optional(),
  academicYear: z.string().trim().max(9).optional(),
  dateFrom: z.string().trim().optional(),
  dateTo: z.string().trim().optional(),
  sort: z.enum(sortValues).optional(),
});

export const photosQuerySchema = z.object({
  cursor: z.string().trim().optional(),
  limit: z.coerce.number().int().min(1).max(180).optional(),
});
