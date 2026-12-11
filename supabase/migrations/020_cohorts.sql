-- Cohorts: an admin creates a cohort and attaches many courses to it. A student who enrolls in
-- one of those courses is placed in the cohort (enrollments.cohort_id).

CREATE TABLE IF NOT EXISTS public.cohorts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  start_date DATE,
  end_date DATE,
  capacity INTEGER CHECK (capacity IS NULL OR capacity > 0),
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'in_progress', 'completed')),
  created_at TIMESTAMPTZ DEFAULT now(),
  CHECK (end_date IS NULL OR start_date IS NULL OR end_date >= start_date)
);

-- Which courses belong to a cohort. One cohort has many courses; a course can be in many cohorts.
CREATE TABLE IF NOT EXISTS public.cohort_courses (
  cohort_id UUID NOT NULL REFERENCES public.cohorts(id) ON DELETE CASCADE,
  course_id UUID NOT NULL REFERENCES public.courses(id) ON DELETE CASCADE,
  PRIMARY KEY (cohort_id, course_id)
);

CREATE INDEX IF NOT EXISTS cohort_courses_course_id_idx ON public.cohort_courses(course_id);

ALTER TABLE public.enrollments
  ADD COLUMN IF NOT EXISTS cohort_id UUID REFERENCES public.cohorts(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS enrollments_cohort_id_idx ON public.enrollments(cohort_id);

ALTER TABLE public.cohorts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cohort_courses ENABLE ROW LEVEL SECURITY;

CREATE POLICY "admin full access cohorts" ON public.cohorts
  FOR ALL USING (public.is_admin());

CREATE POLICY "admin full access cohort_courses" ON public.cohort_courses
  FOR ALL USING (public.is_admin());

-- Students can see the cohorts they belong to, and the courses in them.
CREATE POLICY "students read own cohorts" ON public.cohorts
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM public.enrollments e
      WHERE e.cohort_id = cohorts.id
        AND e.user_id = auth.uid()
    )
  );

CREATE POLICY "students read own cohort courses" ON public.cohort_courses
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM public.enrollments e
      WHERE e.cohort_id = cohort_courses.cohort_id
        AND e.user_id = auth.uid()
    )
  );
