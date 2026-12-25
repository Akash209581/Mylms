-- SQL practice questions and answers. Idempotent: safe to run more than once.
CREATE TABLE IF NOT EXISTS sql_questions (
  id SERIAL PRIMARY KEY,
  college_id INTEGER REFERENCES colleges(id) ON DELETE CASCADE, -- NULL = every college
  title VARCHAR(200) NOT NULL,
  description TEXT NOT NULL,
  difficulty VARCHAR(10) NOT NULL DEFAULT 'EASY' CHECK (difficulty IN ('EASY','MEDIUM','HARD')),
  setup_sql TEXT NOT NULL,        -- tables and rows shown to students
  hidden_setup_sql TEXT,          -- same tables, other rows: catches hard-coded answers
  solution_sql TEXT NOT NULL,
  order_matters BOOLEAN NOT NULL DEFAULT false,
  created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_sql_questions_college ON sql_questions(college_id);

CREATE TABLE IF NOT EXISTS sql_submissions (
  id SERIAL PRIMARY KEY,
  question_id INTEGER NOT NULL REFERENCES sql_questions(id) ON DELETE CASCADE,
  student_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  query TEXT NOT NULL,
  correct BOOLEAN NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_sql_submissions_student ON sql_submissions(student_id, question_id);
