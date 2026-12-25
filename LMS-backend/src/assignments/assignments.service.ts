import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { BatchesService, Principal } from '../batches/batches.service';
import { CodeDto, CreateAssignmentDto, EditAssignmentDto, QuestionFilterDto, QuestionSetDto } from './assignments.dto';
import { answerIndex, forStudent, isCoding, kindSql, visibleSql } from './question-access';
import { SubmissionsService } from './submissions.service';

const PAGE_SIZE = 20;

/** Per student and question: best result for code, latest answer for choice questions. */
const BEST = `SELECT s.student_id, s.question_id, count(*)::int AS attempts,
    CASE WHEN bool_or(s.selected IS NOT NULL) THEN (array_agg(s.score ORDER BY s.id DESC))[1] ELSE max(s.score) END AS score
  FROM question_submissions s WHERE s.assignment_id = $1 GROUP BY 1, 2`;

@Injectable()
export class AssignmentsService {
  constructor(
    @InjectDataSource() private readonly db: DataSource,
    private readonly batches: BatchesService,
    private readonly submissions: SubmissionsService,
  ) {}

  // ---------- Question sets ----------

  private college(user: Principal): number | null {
    if (this.batches.is(user, 'SUPERADMIN')) return null;
    if (!user.collegeId) throw new ForbiddenException('A college is required');
    return user.collegeId;
  }

  private isSuper(user: Principal) { return this.batches.is(user, 'SUPERADMIN'); }

  async sets(user: Principal) {
    return this.db.query(
      `SELECT s.id, s.name, s.college_id IS NULL AS shared, c.name AS "collegeName", u.name AS "createdByName",
         count(q.id)::int AS "questionCount", count(q.id) FILTER (WHERE q.type::text = 'PQ')::int AS "codingCount",
         ($1::boolean OR s.created_by = $3 OR ($4::boolean AND s.college_id = $2::int)) AS "canEdit"
       FROM question_sets s LEFT JOIN colleges c ON c.id = s.college_id LEFT JOIN users u ON u.id = s.created_by
       LEFT JOIN question_set_items i ON i.set_id = s.id LEFT JOIN questions q ON q.id = i.question_id
       WHERE $1::boolean OR s.college_id IS NULL OR s.college_id = $2::int
       GROUP BY s.id, c.name, u.name ORDER BY s.created_at DESC`,
      [this.isSuper(user), this.college(user), user.sub, this.batches.is(user, 'ADMIN')]);
  }

  private async findSet(user: Principal, id: number, edit = false) {
    const set = (await this.sets(user)).find((s: any) => s.id === id);
    if (!set) throw new NotFoundException('Question set not found');
    if (edit && !set.canEdit) throw new ForbiddenException('You can only change question sets you created');
    return set;
  }

  async set(user: Principal, id: number) {
    const set = await this.findSet(user, id);
    const questions = await this.db.query(
      `SELECT q.id, q.type, q."questionText" AS title, q.difficulty, q."topicNames" FROM question_set_items i
       JOIN questions q ON q.id = i.question_id WHERE i.set_id = $1 ORDER BY i.position`, [id]);
    return { ...set, questions };
  }

  /** Questions this user can put in a set. Ones that cannot be graded automatically are left out. */
  async pick(user: Principal, f: QuestionFilterDto) {
    const params: any[] = [this.college(user)];
    const where = [this.isSuper(user) ? `(q.status = 'APPROVED' AND q."isActive" IS NOT FALSE AND $1::int IS NULL)` : visibleSql('$1::int'), kindSql(f.kind)];
    if (f.difficulty) { params.push(f.difficulty); where.push(`q.difficulty::text = $${params.length}`); }
    if (f.search?.trim()) {
      params.push(`%${f.search.trim().replace(/[\\%_]/g, '\\$&')}%`);
      where.push(`(q."questionText" ILIKE $${params.length} OR q."topicNames" ILIKE $${params.length})`);
    }
    params.push(PAGE_SIZE, ((f.page || 1) - 1) * PAGE_SIZE);
    const rows = await this.db.query(
      `SELECT q.id, q.type, q."questionText" AS title, q.difficulty, q."topicNames", count(*) OVER()::int AS total
       FROM questions q WHERE ${where.join(' AND ')} ORDER BY q.id DESC LIMIT $${params.length - 1} OFFSET $${params.length}`, params);
    return { items: rows.map(({ total, ...q }: any) => q), total: rows[0]?.total || 0, pageSize: PAGE_SIZE };
  }

  async saveSet(user: Principal, dto: QuestionSetDto, id?: number) {
    if (id) await this.findSet(user, id, true);
    const college = this.college(user);
    const ok = await this.db.query(
      `SELECT q.id FROM questions q WHERE q.id = ANY($1::int[]) AND ${kindSql()} AND
         ($3::boolean AND q.status = 'APPROVED' OR ${visibleSql('$2::int')}
          OR EXISTS (SELECT 1 FROM question_set_items i WHERE i.set_id = $4::int AND i.question_id = q.id))`,
      [dto.questionIds, college, this.isSuper(user), id || null]);
    if (ok.length !== dto.questionIds.length) throw new BadRequestException('Some questions are not available for this set');
    return this.db.transaction(async (tx) => {
      let setId = id;
      if (setId) await tx.query(`UPDATE question_sets SET name = $2 WHERE id = $1`, [setId, dto.name]);
      else [{ id: setId }] = await tx.query(`INSERT INTO question_sets (name, college_id, created_by) VALUES ($1,$2,$3) RETURNING id`, [dto.name, college, user.sub]);
      await tx.query(`DELETE FROM question_set_items WHERE set_id = $1`, [setId]);
      await tx.query(
        `INSERT INTO question_set_items (set_id, question_id, position) SELECT $1::int, x.id, x.n FROM unnest($2::int[]) WITH ORDINALITY AS x(id, n)`,
        [setId, dto.questionIds]);
      return { id: setId };
    });
  }

  async removeSet(user: Principal, id: number) {
    await this.findSet(user, id, true);
    await this.db.query(`DELETE FROM question_sets WHERE id = $1`, [id]);
    return { success: true };
  }

  // ---------- Assignments (staff) ----------

  async list(user: Principal, batchId: number) {
    await this.batches.managedBatch(user, batchId);
    return this.db.query(
      `SELECT a.id, a.title, a.description, a.due_at AS "dueAt",
         (SELECT count(*)::int FROM assignment_questions aq WHERE aq.assignment_id = a.id) AS "questionCount",
         (SELECT count(DISTINCT s.student_id)::int FROM question_submissions s JOIN batch_students bs ON bs.student_id = s.student_id AND bs.batch_id = a.batch_id WHERE s.assignment_id = a.id) AS "startedCount",
         (SELECT count(*)::int FROM batch_students bs WHERE bs.batch_id = a.batch_id) AS "studentCount"
       FROM batch_assignments a WHERE a.batch_id = $1 ORDER BY a.due_at DESC, a.id DESC`, [batchId]);
  }

  async create(user: Principal, batchId: number, dto: CreateAssignmentDto) {
    await this.batches.managedBatch(user, batchId);
    await this.findSet(user, dto.setId);
    if (new Date(dto.dueAt) <= new Date()) throw new BadRequestException('Choose a due date in the future');
    return this.db.transaction(async (tx) => {
      const [row] = await tx.query(
        `INSERT INTO batch_assignments (batch_id, title, description, due_at, created_by) VALUES ($1,$2,$3,$4,$5) RETURNING id`,
        [batchId, dto.title, dto.description || null, dto.dueAt, user.sub]);
      const copied = await tx.query(
        `INSERT INTO assignment_questions (assignment_id, question_id, position)
         SELECT $1::int, i.question_id, i.position FROM question_set_items i WHERE i.set_id = $2 RETURNING question_id`, [row.id, dto.setId]);
      if (!copied.length) throw new BadRequestException('This question set is empty');
      return row;
    });
  }

  private async managed(user: Principal, id: number) {
    const params: any[] = [id];
    const [row] = await this.db.query(
      `SELECT a.id, a.batch_id AS "batchId", a.title, a.description, a.due_at AS "dueAt" FROM batch_assignments a
       JOIN batches b ON b.id = a.batch_id WHERE a.id = $1 AND ${this.batches.scope(user, params)}`, params);
    if (!row) throw new NotFoundException('Assignment not found');
    return row;
  }

  async update(user: Principal, id: number, dto: EditAssignmentDto) {
    const current = await this.managed(user, id);
    const closed = new Date(current.dueAt) <= new Date();
    if (closed && new Date(dto.dueAt) > new Date()) {
      const [choice] = await this.db.query(
        `SELECT 1 FROM assignment_questions aq JOIN questions q ON q.id = aq.question_id WHERE aq.assignment_id = $1 AND q.type::text <> 'PQ' LIMIT 1`, [id]);
      if (choice) throw new BadRequestException('Students can already see the answers, so this assignment cannot be reopened');
    }
    await this.db.query(`UPDATE batch_assignments SET title = $2, description = $3, due_at = $4 WHERE id = $1`,
      [id, dto.title, dto.description || null, dto.dueAt]);
    return { id };
  }

  async remove(user: Principal, id: number) {
    await this.managed(user, id);
    await this.db.query(`DELETE FROM batch_assignments WHERE id = $1`, [id]);
    return { success: true };
  }

  async report(user: Principal, id: number) {
    const assignment = await this.managed(user, id);
    const [questions, students, best] = await Promise.all([
      this.db.query(
        `SELECT q.id, q.type, q."questionText" AS title FROM assignment_questions aq JOIN questions q ON q.id = aq.question_id
         WHERE aq.assignment_id = $1 ORDER BY aq.position`, [id]),
      this.db.query(
        `SELECT u.id, u.name, u.email, u.registration_number AS "registrationNumber" FROM batch_students bs JOIN users u ON u.id = bs.student_id
         WHERE bs.batch_id = $1 ORDER BY u.name`, [assignment.batchId]),
      this.db.query(BEST, [id]),
    ]);
    return {
      ...assignment, questions,
      students: students.map((s: any) => {
        const scores = questions.map((q: any) => {
          const b = best.find((x: any) => x.student_id === s.id && x.question_id === q.id);
          return b ? { score: b.score === null ? null : Number(b.score), attempts: b.attempts } : null;
        });
        return { ...s, scores, percent: Math.round((scores.reduce((n: number, x: any) => n + (x?.score || 0), 0) / questions.length) * 100) };
      }),
    };
  }

  /** Every answer one student gave, for review by the trainer. */
  async studentWork(user: Principal, id: number, studentId: number) {
    const assignment = await this.managed(user, id);
    const [member] = await this.db.query(`SELECT 1 FROM batch_students WHERE batch_id = $1 AND student_id = $2`, [assignment.batchId, studentId]);
    if (!member) throw new NotFoundException('Student not found in this batch');
    const rows = await this.db.query(
      `SELECT DISTINCT ON (aq.position) q.id, q.type, q."questionText" AS title, q.options, q."correctAnswer", q."expectedOutput",
         s.selected, s.language, s.code, s.status, s.passed, s.total, s.created_at AS "submittedAt"
       FROM assignment_questions aq JOIN questions q ON q.id = aq.question_id
       LEFT JOIN question_submissions s ON s.assignment_id = aq.assignment_id AND s.question_id = q.id AND s.student_id = $2
       WHERE aq.assignment_id = $1
       ORDER BY aq.position, CASE WHEN s.selected IS NULL THEN s.score END DESC NULLS LAST, s.id DESC`, [id, studentId]);
    return rows.map(({ correctAnswer, expectedOutput, ...q }: any) =>
      isCoding(q) ? q : { ...q, correctIndex: answerIndex({ ...q, correctAnswer, expectedOutput }) });
  }

  // ---------- Assignments (student) ----------

  async mine(studentId: number) {
    return this.db.query(
      `SELECT a.id, a.title, a.due_at AS "dueAt", b.name AS "batchName",
         (SELECT count(*)::int FROM assignment_questions aq WHERE aq.assignment_id = a.id) AS "questionCount",
         (SELECT count(DISTINCT s.question_id)::int FROM question_submissions s WHERE s.assignment_id = a.id AND s.student_id = $1) AS "answeredCount"
       FROM batch_assignments a JOIN batches b ON b.id = a.batch_id JOIN batch_students bs ON bs.batch_id = b.id AND bs.student_id = $1
       ORDER BY (a.due_at > now()) DESC, CASE WHEN a.due_at > now() THEN a.due_at END, a.due_at DESC`, [studentId]);
  }

  private async assigned(studentId: number, id: number) {
    const [row] = await this.db.query(
      `SELECT a.id, a.title, a.description, a.due_at AS "dueAt", a.due_at <= now() AS closed, b.name AS "batchName"
       FROM batch_assignments a JOIN batches b ON b.id = a.batch_id
       JOIN batch_students bs ON bs.batch_id = b.id AND bs.student_id = $2 WHERE a.id = $1`, [id, studentId]);
    if (!row) throw new NotFoundException('Assignment not found');
    return row;
  }

  /** Choice answers stay secret until the due date; code results show straight away. */
  async open(studentId: number, id: number) {
    const assignment = await this.assigned(studentId, id);
    const [questions, answers] = await Promise.all([
      this.db.query(`SELECT q.* FROM assignment_questions aq JOIN questions q ON q.id = aq.question_id WHERE aq.assignment_id = $1 ORDER BY aq.position`, [id]),
      this.db.query(
        `SELECT question_id, selected, score, status FROM question_submissions WHERE assignment_id = $1 AND student_id = $2 ORDER BY id`, [id, studentId]),
    ]);
    return {
      ...assignment,
      questions: questions.map((q: any) => {
        const own = answers.filter((a: any) => a.question_id === q.id);
        const last = own[own.length - 1];
        const view = { ...forStudent(q), answered: own.length > 0 };
        if (isCoding(q)) return { ...view, best: own.length ? Math.max(...own.map((a: any) => Number(a.score) || 0)) : null };
        return {
          ...view, selected: last?.selected ?? null,
          ...(assignment.closed ? { correctIndex: answerIndex(q), explanation: q.explanation } : {}),
        };
      }),
    };
  }

  private async openQuestion(studentId: number, id: number, questionId: number) {
    const assignment = await this.assigned(studentId, id);
    if (assignment.closed) throw new ForbiddenException('The due date has passed');
    const [question] = await this.db.query(
      `SELECT q.* FROM assignment_questions aq JOIN questions q ON q.id = aq.question_id WHERE aq.assignment_id = $1 AND q.id = $2`, [id, questionId]);
    if (!question) throw new NotFoundException('Question not found');
    return question;
  }

  async answer(studentId: number, id: number, questionId: number, selected: number) {
    const question = await this.openQuestion(studentId, id, questionId);
    if (isCoding(question) || selected >= question.options.length) throw new BadRequestException('Choose one of the options');
    await this.db.query(
      `INSERT INTO question_submissions (student_id, question_id, assignment_id, selected, status, score) VALUES ($1,$2,$3,$4,'ANSWERED',$5)`,
      [studentId, questionId, id, selected, answerIndex(question) === selected ? 1 : 0]);
    return { success: true };
  }

  async code(studentId: number, id: number, questionId: number, dto: CodeDto) {
    const question = await this.openQuestion(studentId, id, questionId);
    if (!isCoding(question)) throw new BadRequestException('This is not a coding question');
    return this.submissions.submitCode(studentId, question, dto, id);
  }

  async history(studentId: number, id: number, questionId: number) {
    await this.assigned(studentId, id);
    return this.submissions.history(studentId, questionId, id);
  }
}
