-- One certificate per completed course run. A student who takes the same course again in a
-- later cohort gets a new certificate, linked to that run's enrollment and cohort.

ALTER TABLE public.certificates
  ADD COLUMN IF NOT EXISTS enrollment_id UUID REFERENCES public.enrollments(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS cohort_id UUID REFERENCES public.cohorts(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS certificates_enrollment_id_idx ON public.certificates(enrollment_id);

-- Link existing certificates to the student's enrollment in that course. Where there are several
-- enrollments, the earliest completed one is used.
UPDATE public.certificates c
SET enrollment_id = e.id,
    cohort_id = e.cohort_id
FROM (
  SELECT DISTINCT ON (user_id, course_id) id, user_id, course_id, cohort_id
  FROM public.enrollments
  ORDER BY user_id, course_id, completed_at ASC NULLS LAST, enrolled_at ASC
) e
WHERE c.student_id = e.user_id::text
  AND c.course_id = e.course_id
  AND c.enrollment_id IS NULL;
