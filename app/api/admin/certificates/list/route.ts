import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/api-auth";
import { createAdminClient } from "@/lib/supabase/admin";

export async function GET() {
  const auth = await requireAdmin();
  if (!auth.ok) return auth.response;

  const admin = createAdminClient();
  const { data, error } = await admin
    .from("certificates")
    .select("id, user_id:student_id, course_id, issued_at, status, revoke_reason, certificate_number, cohort_id, users(full_name, email), courses(title), cohorts(name)")
    .order("issued_at", { ascending: false });

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  const certificates = ((data ?? []) as Array<Record<string, unknown> & { cohorts: unknown }>).map((c) => {
    const cohort = Array.isArray(c.cohorts) ? c.cohorts[0] : c.cohorts;
    return {
      ...c,
      cohort_name: (cohort as { name?: string } | null)?.name ?? null,
    };
  });

  return NextResponse.json({ certificates });
}
