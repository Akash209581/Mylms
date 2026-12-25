import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { AttendanceDto, BatchDto, FeedbackDto, PollDto, SessionDto } from './batches.dto';

export interface Principal {
  sub: number;
  role: string;
  roles?: string[];
  collegeId?: number;
}

const hasRole = (alias: string, role: string) =>
  `(${alias}.role::text = '${role}' OR ',' || COALESCE(${alias}.roles, '') || ',' LIKE '%,${role},%')`;

/** Attendance can be opened slightly before a class starts. */
const EARLY_ATTENDANCE_MS = 15 * 60 * 1000;

@Injectable()
export class BatchesService {
  constructor(@InjectDataSource() private readonly db: DataSource) {}

  is(user: Principal, role: string) {
    return user.role === role || !!user.roles?.includes(role);
  }

  /** SQL condition limiting batch `b` to what this user may manage. Pushes its own params. */
  scope(user: Principal, params: any[]): string {
    if (this.is(user, 'SUPERADMIN')) return 'TRUE';
    const conditions: string[] = [];
    if (this.is(user, 'ADMIN') && user.collegeId) {
      params.push(user.collegeId);
      conditions.push(`b.college_id = $${params.length}`);
    }
    if (this.is(user, 'INSTRUCTOR')) {
      params.push(user.sub);
      conditions.push(`b.trainer_id = $${params.length} OR b.created_by = $${params.length}`);
    }
    return conditions.length ? `(${conditions.join(' OR ')})` : 'FALSE';
  }

  // Out-of-scope rows are reported as missing so ids can't be probed.
  async managedBatch(user: Principal, id: number) {
    const params: any[] = [id];
    const [batch] = await this.db.query(
      `SELECT b.id, b.name, b.college_id AS "collegeId", b.course_id AS "courseId", b.trainer_id AS "trainerId",
              c.name AS "collegeName", co.title AS "courseTitle", t.name AS "trainerName"
       FROM batches b JOIN colleges c ON c.id = b.college_id
       LEFT JOIN courses co ON co.id = b.course_id LEFT JOIN users t ON t.id = b.trainer_id
       WHERE b.id = $1 AND ${this.scope(user, params)}`, params);
    if (!batch) throw new NotFoundException('Batch not found');
    return batch;
  }

  private async managedSession(user: Principal, id: number) {
    const params: any[] = [id];
    const [session] = await this.db.query(
      `SELECT s.id, s.batch_id AS "batchId", s.title, s.starts_at AS "startsAt", s.status
       FROM class_sessions s JOIN batches b ON b.id = s.batch_id
       WHERE s.id = $1 AND ${this.scope(user, params)}`, params);
    if (!session) throw new NotFoundException('Class not found');
    return session;
  }

  private async managedPoll(user: Principal, id: number) {
    const params: any[] = [id];
    const [poll] = await this.db.query(
      `SELECT p.id, p.status FROM class_polls p JOIN batches b ON b.id = p.batch_id
       WHERE p.id = $1 AND ${this.scope(user, params)}`, params);
    if (!poll) throw new NotFoundException('Poll not found');
    return poll;
  }

  // ---------- Batches ----------

  list(user: Principal) {
    const params: any[] = [];
    return this.db.query(
      `SELECT b.id, b.name, c.name AS "collegeName", co.title AS "courseTitle", t.name AS "trainerName",
        (SELECT count(*)::int FROM batch_students bs WHERE bs.batch_id = b.id) AS "studentCount",
        (SELECT count(*)::int FROM class_sessions s WHERE s.batch_id = b.id AND s.status <> 'CANCELLED') AS "sessionCount",
        (SELECT count(*)::int FROM class_sessions s WHERE s.batch_id = b.id AND s.status = 'COMPLETED') AS "completedCount",
        (SELECT min(s.starts_at) FROM class_sessions s WHERE s.batch_id = b.id AND s.status = 'SCHEDULED' AND s.starts_at > now()) AS "nextClassAt"
       FROM batches b JOIN colleges c ON c.id = b.college_id
       LEFT JOIN courses co ON co.id = b.course_id LEFT JOIN users t ON t.id = b.trainer_id
       WHERE ${this.scope(user, params)} ORDER BY b.created_at DESC`, params);
  }

  /** Choices for the create/edit form. */
  async options(user: Principal, requestedCollegeId?: number) {
    const isSuper = this.is(user, 'SUPERADMIN');
    const colleges = isSuper
      ? await this.db.query(`SELECT id, name FROM colleges WHERE active = true ORDER BY name`)
      : [];
    const collegeId = isSuper ? requestedCollegeId : user.collegeId;
    if (!collegeId) return { colleges, trainers: [], courses: [] };
    const [trainers, courses] = await Promise.all([
      this.db.query(
        `SELECT u.id, u.name FROM users u WHERE u.college_id = $1 AND u.is_active = true AND ${hasRole('u', 'INSTRUCTOR')} ORDER BY u.name`,
        [collegeId]),
      this.db.query(
        `SELECT co.id, co.title FROM courses co WHERE co.status = 'APPROVED' AND (co.college_id = $1
           OR EXISTS (SELECT 1 FROM course_assignments ca WHERE ca.course_id = co.id AND ca.college_id = $1)) ORDER BY co.title`,
        [collegeId]),
    ]);
    return { colleges, trainers, courses };
  }

  private async checkReferences(user: Principal, dto: BatchDto, collegeId: number) {
    const { trainers, courses } = await this.options(user, collegeId);
    if (dto.trainerId && !trainers.some((t: any) => t.id === dto.trainerId)) {
      throw new BadRequestException('Choose a trainer from this college');
    }
    if (dto.courseId && !courses.some((c: any) => c.id === dto.courseId)) {
      throw new BadRequestException('Choose an approved course available to this college');
    }
  }

  async create(user: Principal, dto: BatchDto) {
    const collegeId = this.is(user, 'SUPERADMIN') ? dto.collegeId : user.collegeId;
    if (!collegeId) throw new BadRequestException('A college is required');
    const [college] = await this.db.query(`SELECT id FROM colleges WHERE id = $1`, [collegeId]);
    if (!college) throw new BadRequestException('College not found');
    await this.checkReferences(user, dto, collegeId);
    const [row] = await this.db.query(
      `INSERT INTO batches (name, college_id, course_id, trainer_id, created_by) VALUES ($1,$2,$3,$4,$5) RETURNING id`,
      [dto.name, collegeId, dto.courseId || null, dto.trainerId || null, user.sub]);
    return row;
  }

  async update(user: Principal, id: number, dto: BatchDto) {
    const batch = await this.managedBatch(user, id);
    // A trainer or course already on the batch stays valid even if it has since changed.
    await this.checkReferences(user, {
      ...dto,
      trainerId: dto.trainerId === batch.trainerId ? null : dto.trainerId,
      courseId: dto.courseId === batch.courseId ? null : dto.courseId,
    }, batch.collegeId);
    await this.db.query(`UPDATE batches SET name = $2, course_id = $3, trainer_id = $4 WHERE id = $1`,
      [id, dto.name, dto.courseId || null, dto.trainerId || null]);
    return { id };
  }

  async remove(user: Principal, id: number) {
    await this.managedBatch(user, id);
    await this.db.query(`DELETE FROM batches WHERE id = $1`, [id]);
    return { success: true };
  }

  async detail(user: Principal, id: number) {
    const batch = await this.managedBatch(user, id);
    const [sessions, students] = await Promise.all([
      this.db.query(
        `SELECT s.id, s.title, s.starts_at AS "startsAt", s.duration_minutes AS "durationMinutes",
                s.meeting_link AS "meetingLink", s.status,
          (SELECT count(*)::int FROM session_attendance a WHERE a.session_id = s.id AND a.status <> 'ABSENT') AS "attended",
          (SELECT count(*)::int FROM session_attendance a WHERE a.session_id = s.id) AS "marked",
          (SELECT round(avg(f.rating), 2)::float FROM session_feedback f WHERE f.session_id = s.id) AS "rating",
          (SELECT count(*)::int FROM session_feedback f WHERE f.session_id = s.id) AS "ratingCount"
         FROM class_sessions s WHERE s.batch_id = $1 ORDER BY s.starts_at, s.id`, [id]),
      // Per-student report; only classes where the student was actually marked count.
      this.db.query(
        `SELECT u.id, u.name, u.email, u.registration_number AS "registrationNumber",
          count(a.session_id) FILTER (WHERE a.status = 'PRESENT')::int AS present,
          count(a.session_id) FILTER (WHERE a.status = 'LATE')::int AS late,
          count(a.session_id) FILTER (WHERE a.status = 'ABSENT')::int AS absent
         FROM batch_students bs JOIN users u ON u.id = bs.student_id
         LEFT JOIN (session_attendance a JOIN class_sessions s ON s.id = a.session_id AND s.batch_id = $1 AND s.status <> 'CANCELLED')
           ON a.student_id = u.id
         WHERE bs.batch_id = $1 GROUP BY u.id ORDER BY u.name`, [id]),
    ]);
    return { ...batch, sessions, students };
  }

  // ---------- Students ----------

  async candidates(user: Principal, id: number, search = '') {
    const batch = await this.managedBatch(user, id);
    const term = `%${search.trim().slice(0, 100).replace(/[\\%_]/g, '\\$&')}%`;
    return this.db.query(
      `SELECT u.id, u.name, u.email, u.registration_number AS "registrationNumber" FROM users u
       WHERE u.college_id = $1 AND u.is_active = true AND u.role::text = 'STUDENT'
         AND NOT EXISTS (SELECT 1 FROM batch_students bs WHERE bs.batch_id = $2 AND bs.student_id = u.id)
         AND (u.name ILIKE $3 OR u.email ILIKE $3 OR u.registration_number ILIKE $3)
       ORDER BY u.name LIMIT 200`, [batch.collegeId, id, term]);
  }

  async addStudents(user: Principal, id: number, studentIds: number[]) {
    const batch = await this.managedBatch(user, id);
    const rows = await this.db.query(
      `INSERT INTO batch_students (batch_id, student_id)
       SELECT $1::int, u.id FROM users u WHERE u.id = ANY($2::int[]) AND u.college_id = $3 AND u.role::text = 'STUDENT'
       ON CONFLICT DO NOTHING RETURNING student_id`, [id, studentIds, batch.collegeId]);
    return { added: rows.length };
  }

  async removeStudent(user: Principal, id: number, studentId: number) {
    await this.managedBatch(user, id);
    await this.db.query(`DELETE FROM batch_students WHERE batch_id = $1 AND student_id = $2`, [id, studentId]);
    return { success: true };
  }

  // ---------- Class schedule ----------

  async createSession(user: Principal, batchId: number, dto: SessionDto) {
    await this.managedBatch(user, batchId);
    const [row] = await this.db.query(
      `INSERT INTO class_sessions (batch_id, title, starts_at, duration_minutes, meeting_link) VALUES ($1,$2,$3,$4,$5) RETURNING id`,
      [batchId, dto.title, dto.startsAt, dto.durationMinutes, dto.meetingLink || null]);
    return row;
  }

  async updateSession(user: Principal, id: number, dto: SessionDto) {
    const session = await this.managedSession(user, id);
    await this.db.query(
      `UPDATE class_sessions SET title = $2, starts_at = $3, duration_minutes = $4, meeting_link = $5, status = $6 WHERE id = $1`,
      [id, dto.title, dto.startsAt, dto.durationMinutes, dto.meetingLink || null, dto.status || session.status]);
    return { id };
  }

  async removeSession(user: Principal, id: number) {
    await this.managedSession(user, id);
    await this.db.query(`DELETE FROM class_sessions WHERE id = $1`, [id]);
    return { success: true };
  }

  // ---------- Attendance ----------

  async attendance(user: Principal, sessionId: number) {
    const session = await this.managedSession(user, sessionId);
    const students = await this.db.query(
      `SELECT u.id, u.name, u.email, u.registration_number AS "registrationNumber", a.status
       FROM batch_students bs JOIN users u ON u.id = bs.student_id
       LEFT JOIN session_attendance a ON a.student_id = u.id AND a.session_id = $1
       WHERE bs.batch_id = $2 ORDER BY u.name`, [sessionId, session.batchId]);
    return { session, students };
  }

  /** Saving attendance also marks the class as completed. */
  async saveAttendance(user: Principal, sessionId: number, dto: AttendanceDto) {
    const session = await this.managedSession(user, sessionId);
    if (session.status === 'CANCELLED') throw new BadRequestException('This class was cancelled');
    if (new Date(session.startsAt).getTime() > Date.now() + EARLY_ATTENDANCE_MS) {
      throw new BadRequestException('Attendance opens 15 minutes before the class starts');
    }
    const byStudent = new Map(dto.records.map((r) => [r.studentId, r.status]));
    return this.db.transaction(async (tx) => {
      const saved = await tx.query(
        `INSERT INTO session_attendance (session_id, student_id, status, marked_by)
         SELECT $1::int, r.student_id, r.status, $5::int
         FROM unnest($2::int[], $3::text[]) AS r(student_id, status)
         JOIN batch_students bs ON bs.student_id = r.student_id AND bs.batch_id = $4
         ON CONFLICT (session_id, student_id)
         DO UPDATE SET status = EXCLUDED.status, marked_by = EXCLUDED.marked_by, marked_at = now()
         RETURNING student_id`,
        [sessionId, [...byStudent.keys()], [...byStudent.values()], session.batchId, user.sub]);
      if (!saved.length) throw new BadRequestException('None of these students are in this batch');
      await tx.query(`UPDATE class_sessions SET status = 'COMPLETED' WHERE id = $1`, [sessionId]);
      return { saved: saved.length };
    });
  }

  /** Reviews are returned without student identities so feedback stays honest. */
  async feedback(user: Principal, sessionId: number) {
    const session = await this.managedSession(user, sessionId);
    const reviews = await this.db.query(
      `SELECT rating::int, comment FROM session_feedback WHERE session_id = $1 ORDER BY rating DESC, md5(student_id::text || session_id::text)`,
      [sessionId]);
    return { session, reviews };
  }

  // ---------- Polls ----------

  async polls(user: Principal, batchId: number) {
    await this.managedBatch(user, batchId);
    const polls = await this.db.query(
      `SELECT id, question, options, status, created_at AS "createdAt" FROM class_polls WHERE batch_id = $1 ORDER BY created_at DESC, id DESC`,
      [batchId]);
    return this.withCounts(polls);
  }

  private async withCounts(polls: any[]) {
    if (!polls.length) return [];
    const votes = await this.db.query(
      `SELECT poll_id, option_index::int AS idx, count(*)::int AS n FROM class_poll_votes WHERE poll_id = ANY($1::int[]) GROUP BY 1, 2`,
      [polls.map((p) => p.id)]);
    return polls.map((poll) => {
      const counts = poll.options.map(
        (_: string, i: number) => votes.find((v: any) => v.poll_id === poll.id && v.idx === i)?.n || 0);
      return { ...poll, counts, totalVotes: counts.reduce((a: number, b: number) => a + b, 0) };
    });
  }

  async createPoll(user: Principal, batchId: number, dto: PollDto) {
    await this.managedBatch(user, batchId);
    if (new Set(dto.options.map((o) => o.toLowerCase())).size !== dto.options.length) {
      throw new BadRequestException('Each option must be different');
    }
    const [row] = await this.db.query(
      `INSERT INTO class_polls (batch_id, question, options, status, created_by) VALUES ($1,$2,$3::jsonb,$4,$5) RETURNING id`,
      [batchId, dto.question, JSON.stringify(dto.options), dto.status || 'DRAFT', user.sub]);
    return row;
  }

  async setPollStatus(user: Principal, id: number, status: string) {
    const poll = await this.managedPoll(user, id);
    if (poll.status === 'DRAFT' && status === 'CLOSED') throw new BadRequestException('Start the poll before closing it');
    await this.db.query(`UPDATE class_polls SET status = $2 WHERE id = $1`, [id, status]);
    return { id, status };
  }

  async removePoll(user: Principal, id: number) {
    await this.managedPoll(user, id);
    await this.db.query(`DELETE FROM class_polls WHERE id = $1`, [id]);
    return { success: true };
  }

  // ---------- Student side ----------

  async myClasses(studentId: number) {
    const batches = await this.db.query(
      `SELECT b.id, b.name, b.course_id AS "courseId", co.title AS "courseTitle", t.name AS "trainerName"
       FROM batch_students bs JOIN batches b ON b.id = bs.batch_id
       LEFT JOIN courses co ON co.id = b.course_id LEFT JOIN users t ON t.id = b.trainer_id
       WHERE bs.student_id = $1 ORDER BY b.created_at DESC`, [studentId]);
    if (!batches.length) return [];
    const sessions = await this.db.query(
      `SELECT s.id, s.batch_id AS "batchId", s.title, s.starts_at AS "startsAt", s.duration_minutes AS "durationMinutes",
              s.meeting_link AS "meetingLink", s.status, a.status AS attendance, f.rating::int AS "myRating", f.comment AS "myComment"
       FROM class_sessions s
       LEFT JOIN session_attendance a ON a.session_id = s.id AND a.student_id = $1
       LEFT JOIN session_feedback f ON f.session_id = s.id AND f.student_id = $1
       WHERE s.batch_id = ANY($2::int[]) ORDER BY s.starts_at, s.id`,
      [studentId, batches.map((b: any) => b.id)]);
    return batches.map((batch: any) => ({ ...batch, sessions: sessions.filter((s: any) => s.batchId === batch.id) }));
  }

  async rate(studentId: number, sessionId: number, dto: FeedbackDto) {
    const [row] = await this.db.query(
      `SELECT s.status, a.status AS attendance FROM class_sessions s
       JOIN batch_students bs ON bs.batch_id = s.batch_id AND bs.student_id = $2
       LEFT JOIN session_attendance a ON a.session_id = s.id AND a.student_id = $2 WHERE s.id = $1`,
      [sessionId, studentId]);
    if (!row) throw new NotFoundException('Class not found');
    if (row.status !== 'COMPLETED' || !['PRESENT', 'LATE'].includes(row.attendance)) {
      throw new ForbiddenException('You can only rate classes you attended');
    }
    await this.db.query(
      `INSERT INTO session_feedback (session_id, student_id, rating, comment) VALUES ($1,$2,$3,$4)
       ON CONFLICT (session_id, student_id) DO UPDATE SET rating = EXCLUDED.rating, comment = EXCLUDED.comment`,
      [sessionId, studentId, dto.rating, dto.comment || null]);
    return { success: true };
  }

  /** Counts are hidden until the student has voted or the poll has closed. */
  async myPolls(studentId: number) {
    const polls = await this.db.query(
      `SELECT p.id, p.question, p.options, p.status, b.name AS "batchName", v.option_index::int AS "myVote"
       FROM class_polls p JOIN batches b ON b.id = p.batch_id
       JOIN batch_students bs ON bs.batch_id = b.id AND bs.student_id = $1
       LEFT JOIN class_poll_votes v ON v.poll_id = p.id AND v.student_id = $1
       WHERE p.status <> 'DRAFT' ORDER BY (p.status = 'ACTIVE') DESC, p.created_at DESC, p.id DESC`, [studentId]);
    return (await this.withCounts(polls)).map((poll) =>
      poll.status === 'CLOSED' || poll.myVote !== null ? poll : { ...poll, counts: null, totalVotes: null });
  }

  async vote(studentId: number, pollId: number, optionIndex: number) {
    // Status, membership and option range are checked in the same statement as the write.
    const rows = await this.db.query(
      `INSERT INTO class_poll_votes (poll_id, student_id, option_index)
       SELECT p.id, bs.student_id, $3::int FROM class_polls p
       JOIN batch_students bs ON bs.batch_id = p.batch_id AND bs.student_id = $2
       WHERE p.id = $1 AND p.status = 'ACTIVE' AND $3::int < jsonb_array_length(p.options)
       ON CONFLICT (poll_id, student_id) DO UPDATE SET option_index = EXCLUDED.option_index, voted_at = now()
       RETURNING poll_id`, [pollId, studentId, optionIndex]);
    if (!rows.length) throw new BadRequestException('This poll is not open for your vote');
    return { success: true };
  }
}
