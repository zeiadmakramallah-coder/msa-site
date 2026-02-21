import { jsonError, jsonOk } from "../../../../lib/http";
import { listAcademicYears, listActiveTeams } from "../../../../lib/data-store";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const [teams, years] = await Promise.all([listActiveTeams(), listAcademicYears()]);

    return jsonOk({
      teams,
      academicYears: years,
      sorts: [
        { value: "date_desc", label: "Date (newest first)" },
        { value: "date_asc", label: "Date (oldest first)" },
        { value: "title_asc", label: "Title (A-Z)" },
        { value: "title_desc", label: "Title (Z-A)" },
      ],
    });
  } catch (error) {
    console.error("GET /api/gallery/filters failed", error);
    return jsonError("Failed to fetch gallery filters", 500);
  }
}
