-- Question sets, batch assignments and student answers (assignments + practice).
-- Idempotent: safe to run more than once. Requires 012.
CREATE TABLE IF NOT EXISTS question_sets (
  id SERIAL PRIMARY KEY,
  name VARCHAR(200) NOT NULL,
  college_id INTEGER REFERENCES colleges(id) ON DELETE CASCADE, -- NULL = shared with every college
  created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_question_sets_college ON question_sets(college_id);

CREATE TABLE IF NOT EXISTS question_set_items (
  set_id INTEGER NOT NULL REFERENCES question_sets(id) ON DELETE CASCADE,
  question_id INTEGER NOT NULL REFERENCES questions(id) ON DELETE CASCADE,
  position INTEGER NOT NULL,
  PRIMARY KEY (set_id, question_id)
);

CREATE TABLE IF NOT EXISTS batch_assignments (
  id SERIAL PRIMARY KEY,
  batch_id INTEGER NOT NULL REFERENCES batches(id) ON DELETE CASCADE,
  title VARCHAR(200) NOT NULL,
  description VARCHAR(2000),
  due_at TIMESTAMPTZ NOT NULL,
  created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_batch_assignments_batch ON batch_assignments(batch_id);

-- Copied from the set, so later edits to a set never change given work.
-- RESTRICT: deleting a used question deactivates it instead (see QuestionBankController.delete).
CREATE TABLE IF NOT EXISTS assignment_questions (
  assignment_id INTEGER NOT NULL REFERENCES batch_assignments(id) ON DELETE CASCADE,
  question_id INTEGER NOT NULL REFERENCES questions(id) ON DELETE RESTRICT,
  position INTEGER NOT NULL,
  PRIMARY KEY (assignment_id, question_id)
);
CREATE INDEX IF NOT EXISTS idx_assignment_questions_question ON assignment_questions(question_id);

-- One row per answer. assignment_id NULL = practice.
CREATE TABLE IF NOT EXISTS question_submissions (
  id SERIAL PRIMARY KEY,
  student_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  question_id INTEGER NOT NULL REFERENCES questions(id) ON DELETE RESTRICT,
  assignment_id INTEGER REFERENCES batch_assignments(id) ON DELETE CASCADE,
  selected SMALLINT,          -- choice questions
  language VARCHAR(20),       -- coding questions
  code TEXT,
  status VARCHAR(30) NOT NULL DEFAULT 'PENDING',
  passed INTEGER,
  total INTEGER,
  score NUMERIC(5,4),         -- 0..1, NULL while pending or when the runner failed
  result JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_question_submissions_student ON question_submissions(student_id, question_id);
CREATE INDEX IF NOT EXISTS idx_question_submissions_assignment ON question_submissions(assignment_id) WHERE assignment_id IS NOT NULL;
