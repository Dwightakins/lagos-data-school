-- 1. Allow a student to take a course again (e.g. in a later cohort) once the earlier
--    enrollment is finished. "Finished" = enrollments.completed_at is set (lesson completion).
--    Only one UNFINISHED enrollment per student and course is allowed.
ALTER TABLE public.enrollments DROP CONSTRAINT IF EXISTS unique_user_course;

CREATE UNIQUE INDEX IF NOT EXISTS enrollments_one_open_per_course
  ON public.enrollments (user_id, course_id)
  WHERE completed_at IS NULL;

-- 2. Seat counter per cohort, so two payments can't both take the last seat.
ALTER TABLE public.cohorts
  ADD COLUMN IF NOT EXISTS seats_taken INTEGER NOT NULL DEFAULT 0;

UPDATE public.cohorts c
SET seats_taken = (
  SELECT count(*) FROM public.enrollments e
  WHERE e.cohort_id = c.id
    AND (e.status = 'active' OR e.status IS NULL)
);

-- Claims one seat in the earliest open cohort of the course that has room.
-- The UPDATE checks and increments in one step, so concurrent payments cannot overbook.
CREATE OR REPLACE FUNCTION public.claim_cohort_seat(p_course_id UUID)
RETURNS UUID
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  v_id UUID;
BEGIN
  FOR v_id IN
    SELECT c.id
    FROM public.cohorts c
    JOIN public.cohort_courses cc ON cc.cohort_id = c.id
    WHERE cc.course_id = p_course_id
      AND c.status = 'open'
    ORDER BY c.start_date ASC NULLS LAST, c.created_at ASC
  LOOP
    UPDATE public.cohorts
    SET seats_taken = seats_taken + 1
    WHERE id = v_id
      AND (capacity IS NULL OR seats_taken < capacity);
    IF FOUND THEN
      RETURN v_id;
    END IF;
  END LOOP;
  RETURN NULL;
END;
$$;

-- Gives a seat back when the enrollment it was claimed for could not be saved.
CREATE OR REPLACE FUNCTION public.release_cohort_seat(p_cohort_id UUID)
RETURNS VOID
LANGUAGE sql
SET search_path = public
AS $$
  UPDATE public.cohorts
  SET seats_taken = GREATEST(seats_taken - 1, 0)
  WHERE id = p_cohort_id;
$$;

-- Only the server (service role) may call these, never browsers.
REVOKE EXECUTE ON FUNCTION public.claim_cohort_seat(UUID) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.release_cohort_seat(UUID) FROM PUBLIC, anon, authenticated;
