-- Exam key, entry window, browser rules and audited attempt resets.
-- Idempotent. The exam module also applies this file's column changes at startup.
ALTER TABLE exams ADD COLUMN IF NOT EXISTS exam_key varchar(20);
ALTER TABLE exams ADD COLUMN IF NOT EXISTS entry_window_minutes integer;
ALTER TABLE exams ADD COLUMN IF NOT EXISTS require_fullscreen boolean NOT NULL DEFAULT true;
ALTER TABLE exams ADD COLUMN IF NOT EXISTS block_copy_paste boolean NOT NULL DEFAULT true;
ALTER TABLE exams ADD COLUMN IF NOT EXISTS camera_check boolean NOT NULL DEFAULT true;
ALTER TABLE exam_assignments ADD COLUMN IF NOT EXISTS late_entry_allowed boolean NOT NULL DEFAULT false;

CREATE TABLE IF NOT EXISTS exam_attempt_resets (
  id SERIAL PRIMARY KEY,
  exam_id INTEGER NOT NULL REFERENCES exams(id) ON DELETE CASCADE,
  student_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  action VARCHAR(20) NOT NULL CHECK (action IN ('REOPEN','START_OVER','ALLOW_LATE')),
  reason VARCHAR(500) NOT NULL,
  extra_minutes INTEGER,
  snapshot JSONB, -- the attempt and its code as they were before the reset
  reset_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_exam_attempt_resets_exam ON exam_attempt_resets(exam_id, student_id);
