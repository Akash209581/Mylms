import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { CodeDto, PracticeCheckDto, QuestionFilterDto } from './assignments.dto';
import { answerIndex, forStudent, kindSql, NOT_IN_USE, visibleSql } from './question-access';
import { SubmissionsService } from './submissions.service';

/** Topics and companies are stored as comma-separated text. */
const list = (column: string) => `regexp_split_to_table(COALESCE(${column}, ''), '\\s*,\\s*')`;
const COMPANIES = `concat_ws(',', NULLIF(trim(q.target_companies), ''), NULLIF(trim(q."companiesAppeared"), ''))`;
const contains = (column: string, param: string) =>
  `lower(${param}) = ANY(regexp_split_to_array(lower(trim(${column})), '\\s*,\\s*'))`;

@Injectable()
export class PracticeService {
  constructor(
    @InjectDataSource() private readonly db: DataSource,
    private readonly submissions: SubmissionsService,
  ) {}

  private base(kind: string) { return `${visibleSql('$1::int')} AND ${kindSql(kind)} AND ${NOT_IN_USE}`; }

  private filtered(collegeId: number | undefined, kind: string, f: QuestionFilterDto) {
    const params: any[] = [collegeId ?? null];
    const where = [this.base(kind)];
    if (f.topic) { params.push(f.topic); where.push(contains('q."topicNames"', `$${params.length}`)); }
    if (f.company) { params.push(f.company); where.push(contains(COMPANIES, `$${params.length}`)); }
    if (f.difficulty) { params.push(f.difficulty); where.push(`q.difficulty::text = $${params.length}`); }
    return { params, where: where.join(' AND ') };
  }

  async filters(collegeId: number | undefined, kind: string) {
    const count = (column: string) => this.db.query(
      `SELECT min(x.name) AS name, count(DISTINCT q.id)::int AS count FROM questions q CROSS JOIN LATERAL (SELECT trim(${list(column)}) AS name) x
       WHERE ${this.base(kind)} AND x.name <> '' GROUP BY lower(x.name) ORDER BY 2 DESC, 1`, [collegeId ?? null]);
    const [topics, companies] = await Promise.all([count('q."topicNames"'), count(COMPANIES)]);
    return { topics, companies };
  }

  async mcq(collegeId: number | undefined, f: QuestionFilterDto) {
    const { params, where } = this.filtered(collegeId, 'MCQ', f);
    params.push(f.count || 10);
    const rows = await this.db.query(`SELECT q.* FROM questions q WHERE ${where} ORDER BY random() LIMIT $${params.length}`, params);
    return rows.map(forStudent);
  }

  async check(studentId: number, collegeId: number | undefined, dto: PracticeCheckDto) {
    // Same visibility rules as when the questions were handed out.
    const rows = await this.db.query(
      `SELECT q.* FROM questions q WHERE ${this.base('MCQ')} AND q.id = ANY($2::int[])`,
      [collegeId ?? null, dto.answers.map((a) => a.questionId)]);
    const results = dto.answers.map((a) => {
      const q = rows.find((r: any) => r.id === a.questionId);
      if (!q) return null;
      const correctIndex = answerIndex(q);
      return { questionId: q.id, selected: a.selected, correctIndex, correct: correctIndex === a.selected, explanation: q.explanation };
    }).filter((r): r is NonNullable<typeof r> => r !== null);
    if (!results.length) throw new BadRequestException('These questions are no longer available for practice');
    await this.db.query(
      `INSERT INTO question_submissions (student_id, question_id, selected, status, score)
       SELECT $1::int, x.q, x.s, 'ANSWERED', x.c FROM unnest($2::int[], $3::int[], $4::int[]) AS x(q, s, c)`,
      [studentId, results.map((r) => r.questionId), results.map((r) => r.selected), results.map((r) => (r.correct ? 1 : 0))]);
    return { results, correct: results.filter((r) => r.correct).length, total: results.length };
  }

  coding(studentId: number, collegeId: number | undefined, f: QuestionFilterDto) {
    const { params, where } = this.filtered(collegeId, 'CODING', f);
    params.push(studentId);
    return this.db.query(
      `SELECT q.id, q."questionText" AS title, q.difficulty, q."topicNames", b.best::float AS best
       FROM questions q LEFT JOIN LATERAL (SELECT COALESCE(max(s.score), 0) AS best, count(*) AS n FROM question_submissions s
         WHERE s.question_id = q.id AND s.student_id = $${params.length} AND s.language IS NOT NULL) b ON b.n > 0
       WHERE ${where} ORDER BY q.difficulty, q.id LIMIT 500`, params);
  }

  private async codingQuestion(collegeId: number | undefined, id: number) {
    const [q] = await this.db.query(`SELECT q.* FROM questions q WHERE ${this.base('CODING')} AND q.id = $2`, [collegeId ?? null, id]);
    if (!q) throw new NotFoundException('This question is not available for practice');
    return q;
  }

  async question(collegeId: number | undefined, id: number) { return forStudent(await this.codingQuestion(collegeId, id)); }

  async submit(studentId: number, collegeId: number | undefined, id: number, dto: CodeDto) {
    return this.submissions.submitCode(studentId, await this.codingQuestion(collegeId, id), dto, null);
  }

  history(studentId: number, id: number) { return this.submissions.history(studentId, id, null); }
}
