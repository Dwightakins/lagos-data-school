import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/api-auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { validateCohortFields } from "@/lib/cohorts";

// PATCH /api/admin/cohorts/[id] — update a cohort's details and, when courseIds is sent,
// replace its course list with that set.
export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireAdmin();
  if (!auth.ok) return auth.response;

  const { id } = await params;
  const body = (await request.json()) as {
    name?: string;
    startDate?: string | null;
    endDate?: string | null;
    capacity?: number | null;
    status?: string;
    courseIds?: string[];
  };

  if (body.name !== undefined && !body.name.trim()) {
    return NextResponse.json({ error: "name cannot be empty" }, { status: 400 });
  }
  const invalid = validateCohortFields(body);
  if (invalid) return NextResponse.json({ error: invalid }, { status: 400 });

  const admin = createAdminClient();

  const update: Record<string, unknown> = {};
  if (body.name !== undefined) update.name = body.name.trim();
  if (body.startDate !== undefined) update.start_date = body.startDate || null;
  if (body.endDate !== undefined) update.end_date = body.endDate || null;
  if (body.capacity !== undefined) update.capacity = body.capacity;
  if (body.status !== undefined) update.status = body.status;

  if (Object.keys(update).length > 0) {
    const { error } = await admin.from("cohorts").update(update).eq("id", id);
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  }

  if (body.courseIds !== undefined) {
    const courseIds = [...new Set(body.courseIds)];
    const { error: clearError } = await admin.from("cohort_courses").delete().eq("cohort_id", id);
    if (clearError) return NextResponse.json({ error: clearError.message }, { status: 500 });
    if (courseIds.length > 0) {
      const { error: linkError } = await admin
        .from("cohort_courses")
        .insert(courseIds.map((course_id) => ({ cohort_id: id, course_id })));
      if (linkError) return NextResponse.json({ error: linkError.message }, { status: 500 });
    }
  }

  const { data, error } = await admin.from("cohorts").select("*").eq("id", id).single();
  if (error) return NextResponse.json({ error: error.message }, { status: 404 });
  return NextResponse.json({ cohort: data });
}
