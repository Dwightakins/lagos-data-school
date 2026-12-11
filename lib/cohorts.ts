import type { SupabaseClient } from "@supabase/supabase-js";

const COHORT_STATUSES = ["open", "in_progress", "completed"] as const;

/** Validates the admin-editable cohort fields. Returns an error message, or null when valid. */
export function validateCohortFields(body: {
  name?: string;
  status?: string;
  capacity?: number | null;
  startDate?: string | null;
  endDate?: string | null;
}): string | null {
  if (body.status !== undefined && !(COHORT_STATUSES as readonly string[]).includes(body.status)) {
    return "Invalid status";
  }
  if (body.capacity !== undefined && body.capacity !== null &&
      (!Number.isInteger(body.capacity) || body.capacity <= 0)) {
    return "capacity must be a positive whole number";
  }
  if (body.startDate && body.endDate && body.endDate < body.startDate) {
    return "endDate cannot be before startDate";
  }
  return null;
}

/**
 * Atomically takes one seat in the earliest open cohort of `courseId` that has room.
 * Returns the cohort id, or null when there is no cohort with a free seat.
 * Every successful claim must be paired with an enrollment insert, or released with
 * releaseCohortSeat() if that insert fails.
 */
export async function claimCohortSeat(admin: SupabaseClient, courseId: string): Promise<string | null> {
  const { data, error } = await admin.rpc("claim_cohort_seat", { p_course_id: courseId });
  if (error) {
    console.error("[cohorts] claim_cohort_seat failed:", error.message);
    return null;
  }
  return (data as string | null) ?? null;
}

/** Gives back a seat claimed with claimCohortSeat() when its enrollment was not saved. */
export async function releaseCohortSeat(admin: SupabaseClient, cohortId: string): Promise<void> {
  const { error } = await admin.rpc("release_cohort_seat", { p_cohort_id: cohortId });
  if (error) console.error("[cohorts] release_cohort_seat failed:", error.message);
}

/**
 * Returns the cohort a new paid enrollment in `courseId` should join: the earliest-starting
 * `open` cohort that contains the course and still has room. Returns null when no such cohort
 * exists; the enrollment is then created without a cohort and an admin can assign it later.
 *
 * Capacity counts enrollments that are active or have a NULL status (legacy rows), matching
 * the enrollment query rules in CLAUDE.md.
 */
export async function pickOpenCohortId(admin: SupabaseClient, courseId: string): Promise<string | null> {
  const { data: links } = await admin
    .from("cohort_courses")
    .select("cohort_id")
    .eq("course_id", courseId);

  const cohortIds = ((links ?? []) as Array<{ cohort_id: string }>).map((l) => l.cohort_id);
  if (cohortIds.length === 0) return null;

  const { data: cohorts } = await admin
    .from("cohorts")
    .select("id, capacity")
    .in("id", cohortIds)
    .eq("status", "open")
    .order("start_date", { ascending: true, nullsFirst: false })
    .order("created_at", { ascending: true });

  for (const cohort of (cohorts ?? []) as Array<{ id: string; capacity: number | null }>) {
    if (cohort.capacity === null) return cohort.id;

    const { count } = await admin
      .from("enrollments")
      .select("id", { count: "exact", head: true })
      .eq("cohort_id", cohort.id)
      .or("status.eq.active,status.is.null");

    if ((count ?? 0) < cohort.capacity) return cohort.id;
  }

  return null;
}
