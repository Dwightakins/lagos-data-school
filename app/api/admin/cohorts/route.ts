import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/api-auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { validateCohortFields } from "@/lib/cohorts";

// GET /api/admin/cohorts — every cohort with its courses and enrolled-student count
export async function GET() {
  const auth = await requireAdmin();
  if (!auth.ok) return auth.response;

  const admin = createAdminClient();
  const { data, error } = await admin
    .from("cohorts")
    .select("id, name, start_date, end_date, capacity, status, created_at, cohort_courses(course_id, courses(id, title))")
    .order("start_date", { ascending: true, nullsFirst: false });
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  const cohortIds = (data ?? []).map((c: { id: string }) => c.id);
  const counts: Record<string, number> = {};
  if (cohortIds.length > 0) {
    const { data: rows } = await admin
      .from("enrollments")
      .select("cohort_id")
      .in("cohort_id", cohortIds)
      .or("status.eq.active,status.is.null");
    for (const row of (rows ?? []) as Array<{ cohort_id: string }>) {
      counts[row.cohort_id] = (counts[row.cohort_id] ?? 0) + 1;
    }
  }

  return NextResponse.json({
    cohorts: (data ?? []).map((c: { id: string }) => ({ ...c, enrolled: counts[c.id] ?? 0 })),
  });
}

// POST /api/admin/cohorts — create a cohort with its courses
export async function POST(request: Request) {
  const auth = await requireAdmin();
  if (!auth.ok) return auth.response;

  const body = (await request.json()) as {
    name?: string;
    startDate?: string | null;
    endDate?: string | null;
    capacity?: number | null;
    status?: string;
    courseIds?: string[];
  };

  if (!body.name?.trim()) return NextResponse.json({ error: "name is required" }, { status: 400 });
  const invalid = validateCohortFields(body);
  if (invalid) return NextResponse.json({ error: invalid }, { status: 400 });

  const admin = createAdminClient();
  const { data: cohort, error } = await admin
    .from("cohorts")
    .insert({
      name: body.name.trim(),
      start_date: body.startDate || null,
      end_date: body.endDate || null,
      capacity: body.capacity ?? null,
      status: body.status ?? "open",
    })
    .select()
    .single();
  if (error || !cohort) return NextResponse.json({ error: error?.message ?? "Could not create cohort" }, { status: 500 });

  const courseIds = [...new Set(body.courseIds ?? [])];
  if (courseIds.length > 0) {
    const { error: linkError } = await admin
      .from("cohort_courses")
      .insert(courseIds.map((course_id) => ({ cohort_id: cohort.id, course_id })));
    if (linkError) return NextResponse.json({ error: linkError.message }, { status: 500 });
  }

  return NextResponse.json({ cohort });
}
