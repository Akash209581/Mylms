import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { BatchesService, Principal } from '../batches/batches.service';
import { SqlQueryDto, SqlQuestionDto } from './sql-practice.dto';
import { runSql, sameResult } from './sql-runner';

@Injectable()
export class SqlPracticeService {
  constructor(
    @InjectDataSource() private readonly db: DataSource,
    private readonly batches: BatchesService,
  ) {}

  /** Super admins edit everything, admins their college, instructors what they created. */
  private editable(user: Principal, params: any[]) {
    if (this.batches.is(user, 'SUPERADMIN')) return 'TRUE';
    params.push(user.collegeId ?? null);
    const college = `q.college_id = $${params.length}::int`;
    if (this.batches.is(user, 'ADMIN')) return college;
    params.push(user.sub);
    return `(${college} AND q.created_by = $${params.length})`;
  }

  list(user: Principal) {
    const params: any[] = [this.batches.is(user, 'SUPERADMIN'), user.collegeId ?? null];
    const editable = this.editable(user, params);
    return this.db.query(
      `SELECT q.id, q.title, q.difficulty, q.college_id IS NULL AS shared, c.name AS "collegeName", ${editable} AS "canEdit",
         (SELECT count(DISTINCT s.student_id)::int FROM sql_submissions s WHERE s.question_id = q.id AND s.correct) AS "solvedBy"
       FROM sql_questions q LEFT JOIN colleges c ON c.id = q.college_id
       WHERE $1::boolean OR q.college_id IS NULL OR q.college_id = $2::int ORDER BY q.id DESC`, params);
  }

  async get(user: Principal, id: number) {
    const params: any[] = [id];
    const [row] = await this.db.query(
      `SELECT q.id, q.title, q.description, q.difficulty, q.setup_sql AS "setupSql", q.hidden_setup_sql AS "hiddenSetupSql",
         q.solution_sql AS "solutionSql", q.order_matters AS "orderMatters"
       FROM sql_questions q WHERE q.id = $1 AND ${this.editable(user, params)}`, params);
    if (!row) throw new NotFoundException('SQL question not found');
    return row;
  }

  /** A question is only saved when its own solution works on every data set. */
  private async check(dto: SqlQuestionDto) {
    for (const [label, setup] of [['visible', dto.setupSql], ['hidden', dto.hiddenSetupSql]]) {
      if (!setup) continue;
      const outcome = await runSql(setup, dto.solutionSql);
      if (!outcome.ok) throw new BadRequestException(`With the ${label} data: ${outcome.error}`);
      if (!outcome.result) throw new BadRequestException('The solution must return rows, so end it with a SELECT');
      if (outcome.result.truncated) throw new BadRequestException(`With the ${label} data, the solution returns too many rows (limit 500)`);
      if (label === 'visible' && !outcome.result.rows.length) throw new BadRequestException('The solution returns no rows with the visible data');
    }
  }

  async save(user: Principal, dto: SqlQuestionDto, id?: number) {
    if (id) await this.get(user, id);
    const isSuper = this.batches.is(user, 'SUPERADMIN');
    if (!isSuper && !user.collegeId) throw new ForbiddenException('A college is required');
    await this.check(dto);
    const values = [dto.title, dto.description, dto.difficulty, dto.setupSql, dto.hiddenSetupSql || null, dto.solutionSql, dto.orderMatters];
    if (id) {
      await this.db.query(
        `UPDATE sql_questions SET title = $1, description = $2, difficulty = $3, setup_sql = $4, hidden_setup_sql = $5, solution_sql = $6, order_matters = $7 WHERE id = $8`,
        [...values, id]);
      return { id };
    }
    const [row] = await this.db.query(
      `INSERT INTO sql_questions (title, description, difficulty, setup_sql, hidden_setup_sql, solution_sql, order_matters, college_id, created_by)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING id`, [...values, isSuper ? null : user.collegeId, user.sub]);
    return row;
  }

  async remove(user: Principal, id: number) {
    await this.get(user, id);
    await this.db.query(`DELETE FROM sql_questions WHERE id = $1`, [id]);
    return { success: true };
  }

  // ---------- Students ----------

  listForStudent(user: Principal) {
    return this.db.query(
      `SELECT q.id, q.title, q.difficulty, bool_or(s.correct) AS solved, count(s.id)::int AS attempts
       FROM sql_questions q LEFT JOIN sql_submissions s ON s.question_id = q.id AND s.student_id = $1
       WHERE q.college_id IS NULL OR q.college_id = $2::int GROUP BY q.id
       ORDER BY array_position(ARRAY['EASY','MEDIUM','HARD'], q.difficulty::text), q.id`, [user.sub, user.collegeId ?? null]);
  }

  private async visible(user: Principal, id: number) {
    const [row] = await this.db.query(`SELECT * FROM sql_questions WHERE id = $1 AND (college_id IS NULL OR college_id = $2::int)`, [id, user.collegeId ?? null]);
    if (!row) throw new NotFoundException('SQL question not found');
    return row;
  }

  /** Never includes the solution or the existence of its hidden data. */
  async open(user: Principal, id: number) {
    const q = await this.visible(user, id);
    const [expected, last] = await Promise.all([
      runSql(q.setup_sql, q.solution_sql),
      this.db.query(`SELECT query, correct FROM sql_submissions WHERE question_id = $1 AND student_id = $2 ORDER BY id DESC LIMIT 1`, [id, user.sub]),
    ]);
    return {
      id: q.id, title: q.title, description: q.description, difficulty: q.difficulty, setupSql: q.setup_sql,
      orderMatters: q.order_matters, expected: expected.ok ? expected.result : null, last: last[0] || null,
    };
  }

  async run(user: Principal, id: number, dto: SqlQueryDto) {
    return runSql((await this.visible(user, id)).setup_sql, dto.query);
  }

  async submit(user: Principal, id: number, dto: SqlQueryDto) {
    const q = await this.visible(user, id);
    const own = await runSql(q.setup_sql, dto.query);
    const matches = async (setup: string, answer = runSql(setup, dto.query)) => {
      const [mine, expected] = [await answer, await runSql(setup, q.solution_sql)];
      return mine.ok && expected.ok && sameResult(mine.result, expected.result, q.order_matters);
    };
    const visibleOk = await matches(q.setup_sql, Promise.resolve(own));
    const correct = visibleOk && (!q.hidden_setup_sql || (await matches(q.hidden_setup_sql)));
    await this.db.query(`INSERT INTO sql_submissions (question_id, student_id, query, correct) VALUES ($1,$2,$3,$4)`, [id, user.sub, dto.query, correct]);
    return { correct, visibleOk, outcome: own };
  }
}
