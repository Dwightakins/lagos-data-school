-- exam_attempts already has user_id and taken_at (the time each attempt was made).
-- A repeat course run needs a pass taken after that run started, so an exam passed in an earlier
-- run does not count. This index supports that lookup. Safe to run more than once.
CREATE INDEX IF NOT EXISTS exam_attempts_user_exam_taken_idx
  ON public.exam_attempts (user_id, exam_id, taken_at);
