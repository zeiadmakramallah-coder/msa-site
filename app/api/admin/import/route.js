import { jsonError, jsonOk } from "../../../../lib/http";
import { requireAdminRequest } from "../../../../lib/auth";
import { importPayloadSchema } from "../../../../lib/validation";
import { parseISODate } from "../../../../lib/date";
import { uniqueEventSlug } from "../../../../lib/slug";
import {
  createEvent,
  createUploadJob,
  findEventByIdentity,
  listActiveTeamsWithIds,
  listEventSlugsStartingWith,
} from "../../../../lib/data-store";

export const dynamic = "force-dynamic";

export async function POST(request) {
  try {
    const admin = await requireAdminRequest(request);
    if (!admin) {
      return jsonError("Unauthorized", 401);
    }

    const payload = await request.json();
    const parsed = importPayloadSchema.safeParse(payload);
    if (!parsed.success) {
      return jsonError("Invalid manifest payload", 400, parsed.error.flatten());
    }

    const rows = parsed.data.rows;
    const teams = await listActiveTeamsWithIds();
    const teamMap = new Map(teams.map((team) => [team.slug, team]));

    const errors = [];
    let createdEvents = 0;
    let queuedRows = 0;
    const batchId = `import-${Date.now()}`;

    for (let index = 0; index < rows.length; index += 1) {
      const row = rows[index];
      const team = teamMap.get(row.team_slug);
      const eventDate = parseISODate(row.event_date);
      if (!team || !eventDate) {
        errors.push({
          row: index + 1,
          message: "Invalid team_slug or event_date",
        });
        continue;
      }

      let event = await findEventByIdentity({
        title: row.event_title,
        teamId: team.id,
        eventDate,
        academicYear: row.academic_year,
      });

      if (!event) {
        const slug = await uniqueEventSlug({ listEventSlugsStartingWith }, row.event_title, eventDate);
        event = await createEvent({
          slug,
          title: row.event_title,
          teamId: team.id,
          eventDate,
          academicYear: row.academic_year,
        });
        createdEvents += 1;
      }

      await createUploadJob({
        eventId: event.id,
        originalKey: `import-manifest://${row.file_path}`,
        status: "PENDING",
        metadata: {
          source: "bulk-import-manifest",
          filePath: row.file_path,
          batchId,
          row: index + 1,
          queuedBy: admin.email,
        },
      });
      queuedRows += 1;
    }

    return jsonOk({
      batchId,
      totalRows: rows.length,
      createdEvents,
      queuedRows,
      errors,
    });
  } catch (error) {
    console.error("POST /api/admin/import failed", error);
    return jsonError("Failed to process import manifest", 500);
  }
}
