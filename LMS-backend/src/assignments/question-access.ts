import { publicTestCases } from '../exam/exam-student.service';
import { normalizeMcqLetter } from '../common/mcq-answer.util';

/** Output questions keep their answer in expectedOutput when correctAnswer is empty. */
const ANSWER = `COALESCE(NULLIF(trim(q."correctAnswer"), ''), q."expectedOutput")`;

const CHOICE = `(q.type::text IN ('MCQ','OP') AND CASE WHEN jsonb_typeof(q.options) = 'array' THEN
  q.options ? ${ANSWER} OR (upper(trim(${ANSWER})) ~ '^[A-F]$' AND ascii(upper(trim(${ANSWER}))) - 64 <= jsonb_array_length(q.options))
  ELSE false END)`;
const CODING = `(q.type::text = 'PQ' AND CASE WHEN jsonb_typeof(q."testCases") = 'array' THEN jsonb_array_length(q."testCases") > 0 ELSE false END)`;

export const kindSql = (kind?: string) =>
  kind === 'CODING' ? CODING : kind === 'MCQ' ? CHOICE : `(${CHOICE} OR ${CODING})`;

/** Approved, active and either shared or owned by the college in `param`. */
export const visibleSql = (param: string) =>
  `(q.status = 'APPROVED' AND q."isActive" IS NOT FALSE AND (q.college_id IS NULL OR q.college_id = ${param}))`;

/** Practice reveals answers, so anything still in use for a grade is left out. */
export const NOT_IN_USE = `(NOT EXISTS (SELECT 1 FROM exam_questions eq JOIN exams e ON e.id = eq.exam_id
    WHERE eq.question_id = q.id AND (e.status::text NOT IN ('COMPLETED','ARCHIVED')
      OR EXISTS (SELECT 1 FROM exam_attempts ea WHERE ea.exam_id = e.id AND ea.status::text = 'IN_PROGRESS' AND ea.deadline_at > now())))
  AND NOT EXISTS (SELECT 1 FROM assignment_questions aq JOIN batch_assignments ba ON ba.id = aq.assignment_id
    WHERE aq.question_id = q.id AND ba.due_at > now()))`;

export const isCoding = (q: any) => q.type === 'PQ';

/** Index of the correct option, or -1 when the stored answer matches none. */
export function answerIndex(q: any): number {
  const options: string[] = Array.isArray(q.options) ? q.options.map((o: any) => String(o)) : [];
  const answer = String(q.correctAnswer || '').trim() ? String(q.correctAnswer) : String(q.expectedOutput || '');
  if (q.type === 'OP') {
    const exact = options.findIndex((o) => o.trim() === answer.trim());
    if (exact >= 0) return exact;
  }
  const letter = normalizeMcqLetter(answer, options);
  const index = letter?.length === 1 ? letter.toUpperCase().charCodeAt(0) - 65 : -1;
  return index >= 0 && index < options.length ? index : -1;
}

/** What a student may see: never the answer, solution or hidden test cases. */
export function forStudent(q: any) {
  const base = {
    id: q.id, type: q.type, title: q.questionText, problemStatement: q.problemStatement,
    difficulty: q.difficulty, topicNames: q.topicNames, codeSnippet: q.codeSnippet,
  };
  if (!isCoding(q)) return { ...base, options: q.options };
  return {
    ...base, inputFormat: q.inputFormat, outputFormat: q.outputFormat, constraints: q.constraints,
    allowedLanguages: q.allowed_languages,
    samples: publicTestCases(q.testCases || []).slice(0, 3)
      .map((t: any) => ({ input: t.input, output: t.output, explanation: t.explanation })),
  };
}

export function gradingCases(q: any) {
  const all = q.testCases || [];
  const shown = new Set(publicTestCases(all));
  return all.map((t: any) => ({ input: String(t.input ?? ''), output: String(t.output ?? ''), isPublic: shown.has(t) }));
}
