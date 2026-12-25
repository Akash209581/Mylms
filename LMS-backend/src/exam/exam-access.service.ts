import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { UserRole } from '../entities/user.entity';
import { ResetAttemptDto } from './exam.dto';
import { ExamService } from './exam.service';

interface RequestUser { sub: number; role: UserRole; collegeId?: number; }

/** Lets staff see who has entered an exam and give a student another chance. */
@Injectable()
export class ExamAccessService {
  constructor(
    @InjectDataSource() private readonly db: DataSource,
    private readonly exams: ExamService,
  ) {}

  async overview(user: RequestUser, examId: number) {
    const exam = await this.exams.assertCanReadExam(user, examId);
    const [students, resets] = await Promise.all([
      this.db.query(
        `SELECT u.id, u.name, u.email, u.registration_number AS "registrationNumber", ea.late_entry_allowed AS "lateEntryAllowed",
           a.id AS "attemptId", a.status, a.start_time AS "startedAt", a.end_time AS "endedAt", a.deadline_at AS "deadlineAt",
           a.auto_submitted_reason AS "autoSubmittedReason", a.tab_switch_count AS "tabSwitchCount",
           a.total_score::float AS "totalScore",
           (SELECT count(*)::int FROM exam_attempts x WHERE x.exam_id = $1 AND x.student_id = u.id) AS "attemptCount"
         FROM exam_assignments ea JOIN users u ON u.id = ea.student_id
         LEFT JOIN LATERAL (SELECT * FROM exam_attempts x WHERE x.exam_id = $1 AND x.student_id = u.id ORDER BY x.attempt_number DESC LIMIT 1) a ON true
         WHERE ea.exam_id = $1 ORDER BY u.name, u.id`, [examId]),
      this.db.query(
        `SELECT r.id, r.student_id AS "studentId", r.action, r.reason, r.extra_minutes AS "extraMinutes", r.created_at AS "createdAt", u.name AS "byName"
         FROM exam_attempt_resets r LEFT JOIN users u ON u.id = r.reset_by WHERE r.exam_id = $1 ORDER BY r.id DESC`, [examId]),
    ]);
    return {
      exam: {
        id: exam.id, title: exam.title, status: exam.status, examKey: exam.examKey, startAt: exam.startAt, endAt: exam.endAt,
        entryWindowMinutes: exam.entryWindowMinutes, attemptLimit: exam.attemptLimit, showResults: exam.showResults,
      },
      students: students.map((s: any) => ({ ...s, resets: resets.filter((r: any) => r.studentId === s.id) })),
    };
  }

  async reset(user: RequestUser, examId: number, studentId: number, dto: ResetAttemptDto) {
    const exam = await this.exams.assertCanReadExam(user, examId);
    if (dto.action === 'REOPEN' && !dto.extraMinutes) throw new BadRequestException('Choose how many minutes to give');
    // Both of these need the student to start the exam themselves afterwards.
    if (dto.action !== 'REOPEN' && !['LIVE', 'SCHEDULED'].includes(exam.status)) {
      throw new ConflictException('This exam has ended. Extend its end time first, or reopen the existing attempt.');
    }
    return this.db.transaction(async (tx) => {
      const [assignment] = await tx.query(
        `SELECT id FROM exam_assignments WHERE exam_id = $1 AND student_id = $2 FOR UPDATE`, [examId, studentId]);
      if (!assignment) throw new NotFoundException('This student is not assigned to the exam');
      const [attempt] = await tx.query(
        `SELECT * FROM exam_attempts WHERE exam_id = $1 AND student_id = $2 ORDER BY attempt_number DESC LIMIT 1 FOR UPDATE`, [examId, studentId]);
      if (!attempt && dto.action !== 'ALLOW_LATE') throw new BadRequestException('This student has not started the exam');

      let snapshot: string | null = null;
      if (dto.action !== 'ALLOW_LATE') {
        const submissions = await tx.query(`SELECT * FROM exam_coding_submissions WHERE attempt_id = $1`, [attempt.id]);
        snapshot = JSON.stringify({ attempt, submissions });
      }
      await tx.query(
        `INSERT INTO exam_attempt_resets (exam_id, student_id, action, reason, extra_minutes, snapshot, reset_by) VALUES ($1,$2,$3,$4,$5,$6::jsonb,$7)`,
        [examId, studentId, dto.action, dto.reason, dto.action === 'REOPEN' ? dto.extraMinutes : null, snapshot, user.sub]);

      if (dto.action === 'REOPEN') {
        // Tab switches restart at zero, otherwise an auto-submitted student would be thrown out again at once.
        await tx.query(
          `UPDATE exam_attempts SET status = 'IN_PROGRESS', deadline_at = now() + ($2::int * interval '1 minute'), end_time = NULL,
             mcq_score = NULL, coding_score = NULL, total_score = NULL, passed = NULL, auto_submitted_reason = NULL,
             tab_switch_count = 0, tab_switch_log = '[]', updated_at = now() WHERE id = $1`, [attempt.id, dto.extraMinutes]);
      } else {
        if (dto.action === 'START_OVER') await tx.query(`DELETE FROM exam_attempts WHERE id = $1`, [attempt.id]);
        await tx.query(`UPDATE exam_assignments SET late_entry_allowed = true WHERE id = $1`, [assignment.id]);
      }
      return { success: true };
    });
  }
}
