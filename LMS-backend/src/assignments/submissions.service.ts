import {
  BadRequestException, HttpException, HttpStatus, Injectable, Logger, NotFoundException, ServiceUnavailableException,
} from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { randomUUID } from 'crypto';
import { DataSource } from 'typeorm';
import { ExecutionStatus, resolveLanguageConfig } from '../compiler/compiler.constants';
import { CompilerQueueService } from '../compiler/compiler-queue.service';
import { DockerSandboxService } from '../compiler/docker-sandbox.service';
import { CodeDto } from './assignments.dto';
import { gradingCases } from './question-access';

const POLL_MS = 400;
/** Jobs run one at a time, so a whole class submitting together can take a while. */
const GRADING_TIMEOUT_MS = 15 * 60 * 1000;

/** Stores code submissions and grades them through the existing compiler queue. */
@Injectable()
export class SubmissionsService {
  private readonly logger = new Logger(SubmissionsService.name);

  constructor(
    @InjectDataSource() private readonly db: DataSource,
    private readonly queue: CompilerQueueService,
    private readonly sandbox: DockerSandboxService,
  ) {}

  async submitCode(studentId: number, question: any, dto: CodeDto, assignmentId: number | null) {
    const language = resolveLanguageConfig(dto.language)?.languageKey;
    const allowed = (Array.isArray(question.allowed_languages) ? question.allowed_languages : [])
      .map((l: string) => resolveLanguageConfig(l)?.languageKey).filter(Boolean);
    if (!language || (allowed.length && !allowed.includes(language))) {
      throw new BadRequestException('This language is not allowed for this question');
    }
    // Without this check an unreachable sandbox would be graded as a wrong answer.
    if (!(await this.sandbox.isDockerAvailable())) {
      throw new ServiceUnavailableException('The code runner is not available right now. Your code was not submitted.');
    }
    // One waiting submission per student, enforced in the same statement as the insert.
    const [row] = await this.db.query(
      `INSERT INTO question_submissions (student_id, question_id, assignment_id, language, code)
       SELECT $1::int, $2::int, $3::int, $4::varchar, $5::text
       WHERE NOT EXISTS (SELECT 1 FROM question_submissions WHERE student_id = $1::int AND status = 'PENDING'
         AND created_at > now() - ($6::int * interval '1 millisecond')) RETURNING id`,
      [studentId, question.id, assignmentId, language, dto.code, GRADING_TIMEOUT_MS]);
    if (!row) throw new HttpException('Your previous submission is still being graded', HttpStatus.TOO_MANY_REQUESTS);

    const jobId = `submission-${row.id}-${randomUUID()}`;
    void this.grade(row.id, jobId, {
      jobId, userId: studentId, questionId: question.id, language, code: dto.code,
      executionType: 'SUBMIT' as const, isFinal: false, totalMarks: 1, testCases: gradingCases(question),
    });
    return { id: row.id, status: 'PENDING' };
  }

  private async grade(id: number, jobId: string, payload: any) {
    try {
      await this.queue.enqueueJob(payload);
      const deadline = Date.now() + GRADING_TIMEOUT_MS;
      let job = await this.queue.getJobStatus(jobId);
      while ([ExecutionStatus.QUEUED, ExecutionStatus.RUNNING].includes(job.status) && Date.now() < deadline) {
        await new Promise((resolve) => setTimeout(resolve, POLL_MS));
        job = await this.queue.getJobStatus(jobId);
      }
      const r: any = job.result;
      const cases = r?.publicResults || [];
      const broken = !r || r.totalCases === undefined || cases.some((c: any) => c.status === ExecutionStatus.SYSTEM_ERROR);
      if (broken) return await this.fail(id);
      await this.db.query(
        `UPDATE question_submissions SET status = $2, passed = $3, total = $4, score = $5, result = $6::jsonb WHERE id = $1`,
        [id, r.status, r.passedCases, r.totalCases, r.totalCases ? r.passedCases / r.totalCases : 0,
          JSON.stringify({
            compilationError: r.compilationError?.slice(0, 5000),
            // Postgres text and jsonb cannot hold NUL characters.
            cases: cases.map((c: any) => ({ input: c.input, expected: c.expected, actual: c.actual?.slice(0, 2000), stderr: c.stderr?.slice(0, 2000), passed: c.passed, status: c.status })),
          }).replace(/\\u0000/g, '')]);
    } catch (err: any) {
      this.logger.error(`Grading submission ${id} failed: ${err?.message}`);
      await this.fail(id).catch(() => undefined);
    }
  }

  private fail(id: number) {
    return this.db.query(`UPDATE question_submissions SET status = 'SYSTEM_ERROR' WHERE id = $1`, [id]);
  }

  async mine(studentId: number, id: number) {
    const [row] = await this.db.query(
      `SELECT id, question_id AS "questionId", language, code, passed, total, result, created_at AS "createdAt",
         CASE WHEN status = 'PENDING' AND created_at < now() - ($3::int * interval '1 millisecond') THEN 'SYSTEM_ERROR' ELSE status END AS status
       FROM question_submissions WHERE id = $1 AND student_id = $2 AND language IS NOT NULL`, [id, studentId, GRADING_TIMEOUT_MS]);
    if (!row) throw new NotFoundException('Submission not found');
    return row;
  }

  /** The student's code history for one question, newest first. */
  history(studentId: number, questionId: number, assignmentId: number | null) {
    return this.db.query(
      `SELECT id, language, status, passed, total, code, created_at AS "createdAt" FROM question_submissions
       WHERE student_id = $1 AND question_id = $2 AND assignment_id IS NOT DISTINCT FROM $3::int AND language IS NOT NULL
       ORDER BY id DESC LIMIT 20`, [studentId, questionId, assignmentId]);
  }
}
