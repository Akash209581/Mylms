import { BadRequestException, ForbiddenException, HttpException, HttpStatus, Injectable, NotFoundException } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { BatchesService, Principal } from '../batches/batches.service';
import { JobDto, MessageDto, NoteDto, ProjectDto, TicketDto } from './campus.dto';

const MAX_OPEN_TICKETS = 10;
const MAX_PROJECTS = 50;
const NOTE = `n.id, n.title, n.content, n.link, n.created_at AS "createdAt"`;
const JOB = `j.id, j.title, j.company, j.location, j.description, j.apply_url AS "applyUrl", j.closes_at AS "closesAt", j.created_at AS "createdAt"`;
const PROJECT = `p.id, p.title, p.description, p.repo_url AS "repoUrl", p.live_url AS "liveUrl", p.stage, p.updated_at AS "updatedAt"`;

@Injectable()
export class CampusService {
  constructor(
    @InjectDataSource() private readonly db: DataSource,
    private readonly batches: BatchesService,
  ) {}

  /** UPDATE/DELETE ... RETURNING comes back from TypeORM as [rows, count]. */
  private async changed(sql: string, params: any[], message: string) {
    const [rows] = await this.db.query(sql, params);
    if (!rows.length) throw new NotFoundException(message);
    return { success: true };
  }

  // ---------- Class notes ----------

  async notes(user: Principal, batchId: number) {
    await this.batches.managedBatch(user, batchId);
    return this.db.query(`SELECT ${NOTE} FROM batch_notes n WHERE n.batch_id = $1 ORDER BY n.id DESC`, [batchId]);
  }

  async saveNote(user: Principal, batchId: number, dto: NoteDto, id?: number) {
    await this.batches.managedBatch(user, batchId);
    if (!dto.content && !dto.link) throw new BadRequestException('Add some text or a link');
    const values = [batchId, dto.title, dto.content || null, dto.link || null];
    if (id) {
      return this.changed(`UPDATE batch_notes SET title = $2, content = $3, link = $4 WHERE batch_id = $1 AND id = $5 RETURNING id`, [...values, id], 'Note not found');
    }
    const [row] = await this.db.query(
      `INSERT INTO batch_notes (batch_id, title, content, link, created_by) VALUES ($1,$2,$3,$4,$5) RETURNING id`, [...values, user.sub]);
    return row;
  }

  async removeNote(user: Principal, batchId: number, id: number) {
    await this.batches.managedBatch(user, batchId);
    return this.changed(`DELETE FROM batch_notes WHERE batch_id = $1 AND id = $2 RETURNING id`, [batchId, id], 'Note not found');
  }

  myNotes(studentId: number) {
    return this.db.query(
      `SELECT ${NOTE}, b.name AS "batchName" FROM batch_notes n JOIN batches b ON b.id = n.batch_id
       JOIN batch_students bs ON bs.batch_id = b.id AND bs.student_id = $1 ORDER BY n.id DESC LIMIT 500`, [studentId]);
  }

  // ---------- Jobs ----------

  /** Which listings this user may change: super admins all, admins their college, instructors their own. */
  private jobScope(user: Principal, params: any[]) {
    if (this.batches.is(user, 'SUPERADMIN')) return 'TRUE';
    params.push(user.collegeId ?? null);
    const college = `j.college_id = $${params.length}::int`;
    if (this.batches.is(user, 'ADMIN')) return college;
    params.push(user.sub);
    return `(${college} AND j.created_by = $${params.length})`;
  }

  jobs(user: Principal) {
    const params: any[] = [this.batches.is(user, 'SUPERADMIN'), user.collegeId ?? null];
    const editable = this.jobScope(user, params);
    return this.db.query(
      `SELECT ${JOB}, j.college_id IS NULL AS shared, c.name AS "collegeName", ${editable} AS "canEdit" FROM job_listings j LEFT JOIN colleges c ON c.id = j.college_id
       WHERE $1::boolean OR j.college_id IS NULL OR j.college_id = $2::int ORDER BY j.id DESC LIMIT 500`, params);
  }

  async saveJob(user: Principal, dto: JobDto, id?: number) {
    const values = [dto.title, dto.company, dto.location || null, dto.description, dto.applyUrl, dto.closesAt || null];
    if (id) {
      const params: any[] = [...values, id];
      return this.changed(
        `UPDATE job_listings j SET title = $1, company = $2, location = $3, description = $4, apply_url = $5, closes_at = $6
         WHERE j.id = $7 AND ${this.jobScope(user, params)} RETURNING j.id`, params, 'Job not found');
    }
    const isSuper = this.batches.is(user, 'SUPERADMIN');
    if (!isSuper && !user.collegeId) throw new ForbiddenException('A college is required');
    const [row] = await this.db.query(
      `INSERT INTO job_listings (title, company, location, description, apply_url, closes_at, college_id, created_by) VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING id`,
      [...values, isSuper ? null : user.collegeId, user.sub]);
    return row;
  }

  removeJob(user: Principal, id: number) {
    const params: any[] = [id];
    return this.changed(`DELETE FROM job_listings j WHERE j.id = $1 AND ${this.jobScope(user, params)} RETURNING j.id`, params, 'Job not found');
  }

  openJobs(collegeId?: number) {
    return this.db.query(
      `SELECT ${JOB} FROM job_listings j WHERE (j.college_id IS NULL OR j.college_id = $1::int) AND (j.closes_at IS NULL OR j.closes_at > now())
       ORDER BY j.id DESC LIMIT 500`, [collegeId ?? null]);
  }

  // ---------- Support tickets ----------

  private async thread(ticket: any) {
    const messages = await this.db.query(
      `SELECT m.id, m.body, m.from_staff AS "fromStaff", u.name AS "authorName", m.created_at AS "createdAt"
       FROM support_messages m LEFT JOIN users u ON u.id = m.author_id WHERE m.ticket_id = $1 ORDER BY m.id`, [ticket.id]);
    return { ...ticket, messages };
  }

  async raiseTicket(user: Principal, dto: TicketDto) {
    const [{ open }] = await this.db.query(`SELECT count(*)::int AS open FROM support_tickets WHERE student_id = $1 AND status = 'OPEN'`, [user.sub]);
    if (open >= MAX_OPEN_TICKETS) throw new HttpException('You have too many open requests. Wait for a reply first.', HttpStatus.TOO_MANY_REQUESTS);
    return this.db.transaction(async (tx) => {
      const [ticket] = await tx.query(
        `INSERT INTO support_tickets (student_id, college_id, subject) VALUES ($1,$2,$3) RETURNING id`, [user.sub, user.collegeId ?? null, dto.subject]);
      await tx.query(`INSERT INTO support_messages (ticket_id, author_id, from_staff, body) VALUES ($1,$2,false,$3)`, [ticket.id, user.sub, dto.body]);
      return ticket;
    });
  }

  myTickets(studentId: number) {
    return this.db.query(
      `SELECT id, subject, status, created_at AS "createdAt", updated_at AS "updatedAt" FROM support_tickets WHERE student_id = $1 ORDER BY (status = 'OPEN') DESC, updated_at DESC`, [studentId]);
  }

  private async myTicket(studentId: number, id: number) {
    const [ticket] = await this.db.query(
      `SELECT id, subject, status, created_at AS "createdAt" FROM support_tickets WHERE id = $1 AND student_id = $2`, [id, studentId]);
    if (!ticket) throw new NotFoundException('Request not found');
    return ticket;
  }

  async myThread(studentId: number, id: number) { return this.thread(await this.myTicket(studentId, id)); }

  /** A student's reply reopens a resolved request. */
  async studentReply(user: Principal, id: number, dto: MessageDto) {
    await this.myTicket(user.sub, id);
    return this.reply(id, user.sub, false, dto.body);
  }

  private reply(ticketId: number, authorId: number, fromStaff: boolean, body: string) {
    return this.db.transaction(async (tx) => {
      await tx.query(`INSERT INTO support_messages (ticket_id, author_id, from_staff, body) VALUES ($1,$2,$3,$4)`, [ticketId, authorId, fromStaff, body]);
      await tx.query(`UPDATE support_tickets SET updated_at = now(), status = CASE WHEN $2::boolean THEN status ELSE 'OPEN' END WHERE id = $1`, [ticketId, fromStaff]);
      return { success: true };
    });
  }

  private ticketScope(user: Principal, params: any[]) {
    if (this.batches.is(user, 'SUPERADMIN')) return 'TRUE';
    params.push(user.collegeId ?? null);
    return `t.college_id = $${params.length}::int`;
  }

  tickets(user: Principal, status?: string) {
    const params: any[] = [status === 'RESOLVED' ? 'RESOLVED' : 'OPEN'];
    return this.db.query(
      `SELECT t.id, t.subject, t.status, t.updated_at AS "updatedAt", u.name AS "studentName", u.email AS "studentEmail", c.name AS "collegeName",
         NOT (SELECT m.from_staff FROM support_messages m WHERE m.ticket_id = t.id ORDER BY m.id DESC LIMIT 1) AS "needsReply"
       FROM support_tickets t JOIN users u ON u.id = t.student_id LEFT JOIN colleges c ON c.id = t.college_id
       WHERE t.status = $1 AND ${this.ticketScope(user, params)} ORDER BY t.updated_at DESC LIMIT 500`, params);
  }

  private async staffTicket(user: Principal, id: number) {
    const params: any[] = [id];
    const [ticket] = await this.db.query(
      `SELECT t.id, t.subject, t.status, t.created_at AS "createdAt", u.name AS "studentName", u.email AS "studentEmail"
       FROM support_tickets t JOIN users u ON u.id = t.student_id WHERE t.id = $1 AND ${this.ticketScope(user, params)}`, params);
    if (!ticket) throw new NotFoundException('Request not found');
    return ticket;
  }

  async staffThread(user: Principal, id: number) { return this.thread(await this.staffTicket(user, id)); }

  async staffReply(user: Principal, id: number, dto: MessageDto) {
    await this.staffTicket(user, id);
    return this.reply(id, user.sub, true, dto.body);
  }

  async setTicketStatus(user: Principal, id: number, status: string) {
    await this.staffTicket(user, id);
    await this.db.query(`UPDATE support_tickets SET status = $2, updated_at = now() WHERE id = $1`, [id, status]);
    return { success: true };
  }

  // ---------- Student projects ----------

  projects(studentId: number) {
    return this.db.query(`SELECT ${PROJECT} FROM student_projects p WHERE p.student_id = $1 ORDER BY p.updated_at DESC`, [studentId]);
  }

  async saveProject(studentId: number, dto: ProjectDto, id?: number) {
    const values = [studentId, dto.title, dto.description || null, dto.repoUrl || null, dto.liveUrl || null, dto.stage];
    if (id) {
      return this.changed(
        `UPDATE student_projects SET title = $2, description = $3, repo_url = $4, live_url = $5, stage = $6, updated_at = now() WHERE student_id = $1 AND id = $7 RETURNING id`,
        [...values, id], 'Project not found');
    }
    const [row] = await this.db.query(
      `INSERT INTO student_projects (student_id, title, description, repo_url, live_url, stage)
       SELECT $1::int, $2::varchar, $3::varchar, $4::text, $5::text, $6::varchar
       WHERE (SELECT count(*) FROM student_projects WHERE student_id = $1::int) < ${MAX_PROJECTS} RETURNING id`, values);
    if (!row) throw new BadRequestException(`You can have up to ${MAX_PROJECTS} projects`);
    return row;
  }

  removeProject(studentId: number, id: number) {
    return this.changed(`DELETE FROM student_projects WHERE student_id = $1 AND id = $2 RETURNING id`, [studentId, id], 'Project not found');
  }

  // ---------- Portfolios (staff) ----------

  async portfolios(user: Principal, batchId: number) {
    await this.batches.managedBatch(user, batchId);
    const rows = await this.db.query(
      `SELECT u.id, u.name, u.email, u.github_url AS "githubUrl", u.coding_profiles_data AS profiles,
         u.leetcode_username AS lc, u.codeforces_username AS cf,
         (SELECT count(DISTINCT s.question_id)::int FROM question_submissions s WHERE s.student_id = u.id AND s.language IS NOT NULL AND s.score = 1) AS "solvedHere",
         COALESCE((SELECT json_agg(json_build_object('title', p.title, 'stage', p.stage, 'repoUrl', p.repo_url, 'liveUrl', p.live_url) ORDER BY p.updated_at DESC)
           FROM student_projects p WHERE p.student_id = u.id), '[]'::json) AS projects
       FROM batch_students bs JOIN users u ON u.id = bs.student_id WHERE bs.batch_id = $1 ORDER BY u.name`, [batchId]);
    return rows.map(({ profiles, lc, cf, ...s }: any) => ({
      ...s,
      leetcode: lc ? { url: profiles?.leetcode?.profileUrl, solved: profiles?.leetcode?.totalSolved ?? null } : null,
      codeforces: cf ? { url: profiles?.codeforces?.profileUrl, rating: profiles?.codeforces?.rating ?? null } : null,
    }));
  }
}
