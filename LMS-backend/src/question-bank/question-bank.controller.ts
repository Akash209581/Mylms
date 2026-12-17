import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Body,
  Param,
  UseGuards,
  ParseIntPipe,
  Query,
  UseInterceptors,
  UploadedFile,
  Res,
  Request,
  NotFoundException,
  BadRequestException,
  ConflictException,
  ForbiddenException,
  HttpException,
  OnModuleInit,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import {
  Question,
  QuestionType,
  Difficulty,
  QuestionStatus,
} from '../entities/question.entity';
import { JwtAuthGuard } from '../common/jwt.guard';
import { RolesGuard } from '../common/roles.guard';
import { Roles } from '../common/roles.decorator';
import { UserRole } from '../entities/user.entity';
import { CollegeFilterService } from '../common/college-filter.service';
import {
  IsString,
  IsEnum,
  IsOptional,
  IsArray,
  IsNumber,
  IsInt,
} from 'class-validator';
import { FileInterceptor } from '@nestjs/platform-express';
import { BulkImportService } from './bulk-import.service';
import type { Response } from 'express';
import { normalizeMcqLetter } from '../common/mcq-answer.util';
import {
  DUPLICATE_QUESTION_MESSAGE,
  questionDuplicateKey,
} from '../common/question-duplicate.util';

export class CreateQuestionDto {
  @IsEnum(QuestionType) type: QuestionType;
  @IsString() @IsOptional() topicNames?: string;
  @IsEnum(Difficulty) @IsOptional() difficulty?: Difficulty;
  @IsString() @IsOptional() targetCompanies?: string;
  @IsString() @IsOptional() targetRoles?: string;
  @IsString() @IsOptional() companiesAppeared?: string;
  @IsString() @IsOptional() programmingLanguage?: string;
  @IsNumber() @IsOptional() recentYearAppearing?: number;
  @IsString() @IsOptional() recentMonthAppearing?: string;
  @IsNumber() @IsOptional() likesCount?: number;
  @IsString() @IsOptional() bestPracticeFor?: string;
  @IsString() questionText: string;
  @IsArray() @IsOptional() options?: string[];
  @IsString() @IsOptional() correctAnswer?: string;
  @IsArray() @IsOptional() blanks?: string[];
  @IsArray() @IsOptional() matchingPairs?: { left: string; right: string }[];
  @IsArray() @IsOptional() extraRightMatches?: string[];
  @IsArray() @IsOptional() jumbledStatements?: string[];
  @IsString() @IsOptional() problemStatement?: string;
  @IsString() @IsOptional() inputFormat?: string;
  @IsString() @IsOptional() outputFormat?: string;
  @IsString() @IsOptional() constraints?: string;
  @IsArray() @IsOptional() allowedLanguages?: string[];
  @IsArray() @IsOptional() testCases?: {
    input: string;
    output: string;
    explanation?: string;
  }[];
  @IsString() @IsOptional() codeSnippet?: string;
  @IsString() @IsOptional() expectedOutput?: string;
  @IsString() @IsOptional() explanation?: string;
  @IsString() @IsOptional() correctCode?: string;
  @IsArray() @IsOptional() hints?: string[];
  @IsString() @IsOptional() domain?: string;
  @IsString() @IsOptional() description?: string;
  @IsNumber() @IsOptional() collegeId?: number; // SUPERADMIN can specify organization
  @IsEnum(QuestionStatus) @IsOptional() status?: QuestionStatus;
  @IsString() @IsOptional() rejectionReason?: string;
  @IsString() @IsOptional() questionNumber?: string;
}

@Controller('question-bank')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.SUPERADMIN, UserRole.ADMIN, UserRole.INSTRUCTOR, UserRole.QUESTION_CREATOR)
export class QuestionBankController implements OnModuleInit {
  constructor(
    @InjectRepository(Question)
    private questionRepo: Repository<Question>,
    private bulkImportService: BulkImportService,
    private CollegeFilterService: CollegeFilterService,
  ) { }

  async onModuleInit() {
    try {
      await this.questionRepo.query(`
        DO $$ 
        BEGIN 
          IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='questions' AND column_name='questionNumber') THEN
            ALTER TABLE questions ALTER COLUMN "questionNumber" DROP NOT NULL;
          END IF;
          IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='questions' AND column_name='question_number') THEN
            ALTER TABLE questions ALTER COLUMN question_number DROP NOT NULL;
          END IF;
          IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='questions' AND column_name='college_id') THEN
            ALTER TABLE questions ALTER COLUMN college_id DROP NOT NULL;
          END IF;
          IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='questions' AND column_name='companiesAppeared') THEN
            ALTER TABLE questions ALTER COLUMN "companiesAppeared" DROP NOT NULL;
          END IF;
          IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='questions' AND column_name='companies_appeared') THEN
            ALTER TABLE questions ALTER COLUMN companies_appeared DROP NOT NULL;
          END IF;
          IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='questions' AND column_name='target_roles') THEN
            ALTER TABLE questions ADD COLUMN target_roles VARCHAR(500);
          END IF;
          IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='questions' AND column_name='recent_month_appearing') THEN
            ALTER TABLE questions ADD COLUMN recent_month_appearing VARCHAR(50);
          END IF;
          IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='questions' AND column_name='likes_count') THEN
            ALTER TABLE questions ADD COLUMN likes_count INT DEFAULT 0;
          END IF;
          IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='exam_attempts' AND column_name='question_order') THEN
            ALTER TABLE exam_attempts ADD COLUMN question_order JSONB;
          END IF;
          IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='exam_attempts' AND column_name='option_mappings') THEN
            ALTER TABLE exam_attempts ADD COLUMN option_mappings JSONB;
          END IF;
        END $$;
      `);
    } catch (e: any) {
      console.warn('Could not auto-migrate questions constraints:', e?.message);
    }
  }

  private async generateQuestionNumber(
    type: QuestionType,
  ): Promise<string> {
    const prefix = type; // MCQ, FIB, MQ, JC, PQ, OP

    // Find the last question created of this type with a valid questionNumber
    const lastQuestion = await this.questionRepo
      .createQueryBuilder('q')
      .where('q.type = :type', { type })
      .andWhere('q.questionNumber IS NOT NULL')
      .orderBy('q.id', 'DESC')
      .getOne();

    let nextNum = 1;
    if (lastQuestion && lastQuestion.questionNumber) {
      // Extract numeric part. e.g. MCQ0010 -> 0010 -> 10
      const numericPart = lastQuestion.questionNumber.replace(prefix, '');
      const lastNum = parseInt(numericPart, 10);
      if (!isNaN(lastNum)) {
        nextNum = lastNum + 1;
      }
    }

    // Ensure we don't accidentally conflict if someone manually edited numbers
    let numStr = String(nextNum).padStart(4, '0');
    let finalCode = `${prefix}${numStr}`;

    let exists = await this.questionRepo.findOne({ where: { questionNumber: finalCode } });
    while (exists) {
      nextNum++;
      numStr = String(nextNum).padStart(4, '0');
      finalCode = `${prefix}${numStr}`;
      exists = await this.questionRepo.findOne({ where: { questionNumber: finalCode } });
    }

    return finalCode;
  }

  private async assertQuestionIsNew(
    type: QuestionType,
    questionText: string,
    collegeId?: number | null,
    excludeId?: number,
  ) {
    const incoming = questionDuplicateKey(type, questionText);
    if (!incoming.endsWith(':')) {
      const qb = this.questionRepo
        .createQueryBuilder('q')
        .select(['q.id', 'q.type', 'q.questionText'])
        .where(collegeId ? 'q.collegeId = :collegeId' : 'q.collegeId IS NULL', { collegeId })
        .andWhere('q.type = :type', { type })
        .andWhere('(q.isActive IS NULL OR q.isActive = true)');
      if (excludeId) qb.andWhere('q.id != :excludeId', { excludeId });
      const matches = await qb.getMany();
      if (matches.some((q) => questionDuplicateKey(q.type, q.questionText) === incoming)) {
        throw new ConflictException(DUPLICATE_QUESTION_MESSAGE);
      }
    }
  }

  @Get('pending')
  @Roles(UserRole.SUPERADMIN, UserRole.ADMIN)
  async getPendingQuestions(@Request() req: any) {
    const qb = this.questionRepo.createQueryBuilder('q')
      .leftJoinAndSelect('q.creator', 'creator')
      .leftJoinAndSelect('q.college', 'college')
      .where('q.status = :status', { status: QuestionStatus.PENDING_APPROVAL })
      .andWhere('(q.isActive IS NULL OR q.isActive = true)');

    if (this.effectiveRole(req) === UserRole.ADMIN && req.user?.collegeId) {
      qb.andWhere('q.collegeId = :cid', { cid: req.user.collegeId });
    }

    return qb.orderBy('q.createdAt', 'DESC').getMany();
  }

  /**
   * RolesGuard authorizes off the `roles` array, so branching on the singular
   * `role` here would skip the college scoping for any multi-role account.
   * Highest privilege wins, matching the superadmin controller's primaryRole().
   */
  private effectiveRole(req: any): UserRole {
    const roles: string[] = req?.user?.roles || (req?.user?.role ? [req.user.role] : []);
    const priority = [
      UserRole.SUPERADMIN,
      UserRole.ADMIN,
      UserRole.INSTRUCTOR,
      UserRole.QUESTION_CREATOR,
      UserRole.CONTENT_CREATOR,
      UserRole.STUDENT,
    ];
    return priority.find((r) => roles.includes(r)) ?? req?.user?.role;
  }

  @Put(':id/approve')
  @Roles(UserRole.SUPERADMIN, UserRole.ADMIN)
  async approveQuestion(@Param('id', ParseIntPipe) id: number, @Request() req: any) {
    const question = await this.questionRepo.findOne({ where: { id } });
    if (!question) throw new NotFoundException('Question not found');
    this.CollegeFilterService.assertCollegeAccess(
      this.effectiveRole(req), req.user?.collegeId, question.collegeId, 'approve',
    );
    let questionNumber = question.questionNumber;
    if (!questionNumber) {
      questionNumber = await this.generateQuestionNumber(question.type);
    }
    await this.questionRepo.update(id, {
      status: QuestionStatus.APPROVED,
      questionNumber,
      approvedBy: req.user.sub,
      rejectionReason: undefined,
    });
    return { success: true, questionNumber, message: 'Question approved successfully' };
  }

  @Put(':id/reject')
  @Roles(UserRole.SUPERADMIN, UserRole.ADMIN)
  async rejectQuestion(
    @Param('id', ParseIntPipe) id: number,
    @Body('reason') reason: string,
    @Request() req: any,
  ) {
    const question = await this.questionRepo.findOne({ where: { id } });
    if (!question) throw new NotFoundException('Question not found');
    this.CollegeFilterService.assertCollegeAccess(
      this.effectiveRole(req), req.user?.collegeId, question.collegeId, 'reject',
    );
    await this.questionRepo.update(id, {
      status: QuestionStatus.REJECTED,
      approvedBy: req.user.sub,
      rejectionReason: reason || 'Does not meet assessment standards',
    });
    return { success: true, message: 'Question rejected' };
  }

  @Get()
  async getAll(
    @Query('type') type?: string,
    @Query('difficulty') difficulty?: string,
    @Query('topic') topic?: string,
    @Query('domain') domain?: string,
    @Query('status') status?: string,
    @Query('targetCompanies') targetCompanies?: string,
    @Query('targetRoles') targetRoles?: string,
    @Query('search') search?: string,
    @Query('limit') limit?: string,
    @Query('page') page?: string,
    @Request() req?: any,
  ) {
    const userRole = this.effectiveRole(req);
    const userCollegeId = req?.user?.collegeId;
    const userId = req?.user?.sub;

    // Get organization filter based on user role
    const collegeFilter = this.CollegeFilterService.getCollegeFilter(
      userRole,
      userCollegeId,
    );

    const qb = this.questionRepo.createQueryBuilder('q')
      .leftJoinAndSelect('q.creator', 'creator')
      .leftJoinAndSelect('q.approver', 'approver')
      .where('(q.isActive IS NULL OR q.isActive = true)');

    // Apply organization filter (SUPERADMIN bypasses, others filtered by org)
    if (collegeFilter.collegeId) {
      qb.andWhere('q.collegeId = :collegeId', {
        collegeId: collegeFilter.collegeId
      });
    }

    // Filter questions by status
    if (status) {
      if (status !== 'ALL') {
        qb.andWhere('q.status = :status', { status });
      }
    } else if (userRole === UserRole.QUESTION_CREATOR) {
      // Question creators see their own questions (all statuses) plus APPROVED questions from other creators
      qb.andWhere('(q.createdBy = :userId OR q.status = :apprStatus)', {
        userId,
        apprStatus: QuestionStatus.APPROVED,
      });
    } else if (userRole !== UserRole.SUPERADMIN && userRole !== UserRole.ADMIN) {
      // Students/Instructors only see approved questions
      qb.andWhere('q.status = :status', { status: QuestionStatus.APPROVED });
    }

    if (type) qb.andWhere('q.type = :type', { type });
    if (difficulty)
      qb.andWhere('q.difficulty = :difficulty', { difficulty });
    if (domain)
      qb.andWhere('q.domain = :domain', { domain });
    if (targetCompanies) {
      qb.andWhere('q.targetCompanies ILIKE :tc', { tc: `%${targetCompanies}%` });
    }
    if (targetRoles) {
      qb.andWhere('q.targetRoles ILIKE :tr', { tr: `%${targetRoles}%` });
    }
    if (topic)
      qb.andWhere('q.topicNames ILIKE :topic', { topic: `%${topic}%` });
    if (search?.trim()) {
      qb.andWhere(
        '(q.questionText ILIKE :search OR q.problemStatement ILIKE :search OR q.topicNames ILIKE :search OR q.targetRoles ILIKE :search OR q.targetCompanies ILIKE :search)',
        { search: `%${search.trim()}%` },
      );
    }
    const take = limit ? Math.min(Math.max(parseInt(limit, 10) || 50, 1), 200) : undefined;
    if (page) {
      const pageNum = Math.max(1, parseInt(page, 10) || 1);
      const pageSize = take || 10;
      qb.take(pageSize).skip((pageNum - 1) * pageSize);
      const [items, total] = await qb.orderBy('q.createdAt', 'DESC').getManyAndCount();
      return { items, total, page: pageNum, pageSize, totalPages: Math.ceil(total / pageSize) };
    }
    if (take) qb.take(take);
    return qb.orderBy('q.createdAt', 'DESC').getMany();
  }

  @Post(':id/like')
  async toggleLike(
    @Param('id', ParseIntPipe) id: number,
    @Body('liked') liked?: boolean,
  ) {
    const question = await this.questionRepo.findOne({ where: { id } });
    if (!question) throw new NotFoundException('Question not found');
    const increment = liked === false ? -1 : 1;
    const currentLikes = typeof question.likesCount === 'number' ? question.likesCount : 0;
    const newLikes = Math.max(0, currentLikes + increment);
    await this.questionRepo.update(id, { likesCount: newLikes });
    return { success: true, likesCount: newLikes };
  }

  @Get('stats')
  async getStats(@Request() req?: any) {
    const userRole = this.effectiveRole(req);
    const userCollegeId = req?.user?.collegeId;
    const userId = req?.user?.sub;

    // Get organization filter based on user role
    const collegeFilter = this.CollegeFilterService.getCollegeFilter(
      userRole,
      userCollegeId,
    );

    const activeCond = '(q.isActive IS NULL OR q.isActive = true)';
    let statusFilter = 'q.status = :apprStatus';
    let statusParams: any = { apprStatus: QuestionStatus.APPROVED };
    if (userRole === UserRole.QUESTION_CREATOR) {
      statusFilter = '(q.createdBy = :userId OR q.status = :apprStatus)';
      statusParams = { userId, apprStatus: QuestionStatus.APPROVED };
    }

    // Build base query with organization filter
    const baseQuery = this.questionRepo.createQueryBuilder('q')
      .where(activeCond)
      .andWhere(statusFilter, statusParams);
    if (collegeFilter.collegeId) {
      baseQuery.andWhere('q.collegeId = :collegeId', {
        collegeId: collegeFilter.collegeId
      });
    }

    const total = await baseQuery.getCount();

    const byType = await this.questionRepo
      .createQueryBuilder('q')
      .select('q.type', 'type')
      .addSelect('COUNT(*)', 'count')
      .where(activeCond)
      .andWhere(statusFilter, statusParams)
      .andWhere(collegeFilter.collegeId ? 'q.collegeId = :collegeId' : '1=1',
        collegeFilter.collegeId ? { collegeId: collegeFilter.collegeId } : {})
      .groupBy('q.type')
      .getRawMany();

    const byDifficulty = await this.questionRepo
      .createQueryBuilder('q')
      .select('q.difficulty', 'difficulty')
      .addSelect('COUNT(*)', 'count')
      .where(activeCond)
      .andWhere(statusFilter, statusParams)
      .andWhere(collegeFilter.collegeId ? 'q.collegeId = :collegeId' : '1=1',
        collegeFilter.collegeId ? { collegeId: collegeFilter.collegeId } : {})
      .groupBy('q.difficulty')
      .getRawMany();

    return { total, byType, byDifficulty };
  }

  @Post('upload-image')
  @Roles(UserRole.SUPERADMIN, UserRole.ADMIN, UserRole.INSTRUCTOR, UserRole.QUESTION_CREATOR)
  @UseInterceptors(FileInterceptor('file', {
    limits: { fileSize: 10 * 1024 * 1024 }
  }))
  async uploadQuestionImage(@UploadedFile() file: any) {
    if (!file) {
      throw new BadRequestException('No image file uploaded');
    }

    const fs = require('fs');
    const path = require('path');

    const baseUploadsDir = process.env.UPLOADS_DIR || path.join(process.cwd(), 'uploads');
    const questionUploadsDir = path.join(baseUploadsDir, 'questions');
    if (!fs.existsSync(questionUploadsDir)) {
      fs.mkdirSync(questionUploadsDir, { recursive: true });
    }
    const ext = (path.extname(file.originalname) || '.png').toLowerCase();
    const shortId = Math.random().toString(36).substring(2, 9);
    const safeName = `img_${shortId}${ext}`;
    const filePath = path.join(questionUploadsDir, safeName);
    fs.writeFileSync(filePath, file.buffer);
    const fileUrl = `/uploads/questions/${safeName}`;

    return { url: fileUrl };
  }

  @Post('bulk-import')
  @Roles(UserRole.SUPERADMIN, UserRole.ADMIN, UserRole.INSTRUCTOR, UserRole.QUESTION_CREATOR)
  @UseInterceptors(FileInterceptor('file'))
  async bulkImport(@UploadedFile() file: any, @Request() req: any) {
    const userRole = this.effectiveRole(req);
    const userCollegeId = req?.user?.collegeId;

    // Validate user has collegeId (except SUPERADMIN and QUESTION_CREATOR who can import globally)
    if (userRole !== UserRole.SUPERADMIN && userRole !== UserRole.QUESTION_CREATOR && !userCollegeId) {
      throw new BadRequestException('User must belong to an organization to import questions');
    }

    // For now, use user's collegeId. Later, SUPERADMIN can specify target org
    const collegeId = userCollegeId || 1; // Fallback to org 1 for SUPERADMIN if needed

    const result = await this.bulkImportService.importQuestionsFromFile(
      file,
      req.user.email || 'Unknown',
      collegeId,
    );
    return result;
  }

  @Post('bulk-import/error-report')
  @Roles(UserRole.SUPERADMIN, UserRole.ADMIN, UserRole.INSTRUCTOR, UserRole.QUESTION_CREATOR)
  async downloadErrorReport(@Body() body: any, @Res() res: Response) {
    const { errorDetails } = body;

    if (!errorDetails || !Array.isArray(errorDetails)) {
      res.status(400).json({ message: 'Invalid error details' });
      return;
    }

    const csvRows = [
      ['Row Number', 'Error Reason', 'Data'].join(','),
      ...errorDetails.map((err) =>
        [
          err.rowNumber,
          `"${err.reason}"`,
          `"${JSON.stringify(err.data).replace(/"/g, '""')}"`,
        ].join(','),
      ),
    ];

    const csv = csvRows.join('\n');

    res.setHeader('Content-Type', 'text/csv');
    res.setHeader(
      'Content-Disposition',
      'attachment; filename=error_report.csv',
    );
    res.send(csv);
  }

  @Get('bulk-import/template')
  @Roles(UserRole.SUPERADMIN, UserRole.ADMIN, UserRole.INSTRUCTOR, UserRole.QUESTION_CREATOR)
  async downloadTemplate(@Res() res: Response) {
    const buffer = await this.bulkImportService.generateTemplate();
    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    );
    res.setHeader(
      'Content-Disposition',
      'attachment; filename=question_bank_import_template.xlsx',
    );
    res.send(buffer);
  }

  @Get(':id')
  async getOne(@Param('id', ParseIntPipe) id: number, @Request() req?: any) {
    try {
      const question = await this.questionRepo.findOne({
        where: { id },
        relations: ['creator', 'approver'],
      });

      if (!question) {
        return null;
      }

      const userRole = this.effectiveRole(req);
      const userCollegeId = req?.user?.collegeId;
      const targetCollegeId = question.collegeId;

      if (!this.CollegeFilterService.canAccessCollege(
        userRole,
        userCollegeId,
        targetCollegeId,
      )) {
        return null;
      }

      return question;
    } catch (error) {
      console.error('Error fetching question:', error);
      throw new Error(`Failed to fetch question: ${error.message}`);
    }
  }

  @Post()
  @Roles(UserRole.SUPERADMIN, UserRole.ADMIN, UserRole.INSTRUCTOR, UserRole.QUESTION_CREATOR)
  async create(@Body() dto: CreateQuestionDto, @Request() req?: any) {
    try {
      const userRole = this.effectiveRole(req);
      const userCollegeId = req?.user?.collegeId;
      const userId = req?.user?.sub;

      // Validate user has collegeId (SUPERADMIN and QUESTION_CREATOR are global roles)
      if (userRole !== UserRole.SUPERADMIN && userRole !== UserRole.QUESTION_CREATOR && !userCollegeId) {
        throw new BadRequestException('User must belong to an organization to create questions');
      }

      // For global roles (QUESTION_CREATOR / SUPERADMIN), collegeId defaults to null (global question bank)
      let collegeId: number | null = null;
      if (userRole === UserRole.SUPERADMIN && dto.collegeId) {
        collegeId = dto.collegeId;
      } else if (userRole === UserRole.ADMIN || userRole === UserRole.INSTRUCTOR) {
        collegeId = userCollegeId || null;
      } else if (userCollegeId) {
        collegeId = userCollegeId;
      }

      // Verify that the collegeId actually exists in the DB if one was supplied
      if (collegeId) {
        const collegeExists = await this.questionRepo.manager.query(
          'SELECT id FROM colleges WHERE id = $1 LIMIT 1',
          [collegeId],
        ).catch(() => []);
        if (!collegeExists || collegeExists.length === 0) {
          collegeId = null;
        }
      }

      await this.assertQuestionIsNew(dto.type, dto.questionText, collegeId);

      if (dto.type === QuestionType.MCQ && dto.correctAnswer) {
        dto.correctAnswer = normalizeMcqLetter(dto.correctAnswer, dto.options) || dto.correctAnswer;
      }

      // If QUESTION_CREATOR, mark as DRAFT or PENDING_APPROVAL and record createdBy
      let status = QuestionStatus.APPROVED;
      if (userRole === UserRole.QUESTION_CREATOR) {
        status = dto.status === QuestionStatus.DRAFT ? QuestionStatus.DRAFT : QuestionStatus.PENDING_APPROVAL;
      } else if (dto.status) {
        status = dto.status;
      }

      // Only generate official questionNumber if status is APPROVED
      let questionNumber: string | null = null;
      if (status === QuestionStatus.APPROVED) {
        questionNumber = await this.generateQuestionNumber(dto.type);
      }

      const allowedLanguages = dto.type === QuestionType.PQ
        ? (Array.isArray(dto.allowedLanguages) && dto.allowedLanguages.length > 0 ? dto.allowedLanguages : ['Python'])
        : null;

      const q = this.questionRepo.create({
        ...dto,
        allowedLanguages: allowedLanguages as any,
        targetCompanies: dto.targetCompanies ?? undefined,
        targetRoles: dto.targetRoles ?? undefined,
        companiesAppeared: dto.companiesAppeared ?? undefined,
        questionNumber: questionNumber as any,
        collegeId: collegeId || undefined,
        status,
        createdBy: userId,
      });
      try {
        return await this.questionRepo.save(q);
      } catch (saveErr: any) {
        if (saveErr.message && (saveErr.message.includes('questionNumber') || saveErr.message.includes('not-null'))) {
          await this.questionRepo.query('ALTER TABLE questions ALTER COLUMN "questionNumber" DROP NOT NULL;').catch(() => {});
          await this.questionRepo.query('ALTER TABLE questions ALTER COLUMN question_number DROP NOT NULL;').catch(() => {});
          return await this.questionRepo.save(q);
        }
        throw saveErr;
      }
    } catch (err: any) {
      if (err instanceof BadRequestException || err instanceof ConflictException || err instanceof NotFoundException) {
        throw err;
      }
      console.error('Error creating question:', err);
      throw new BadRequestException(err.message || 'Failed to create question');
    }
  }

  @Put(':id')
  @Roles(UserRole.SUPERADMIN, UserRole.ADMIN, UserRole.INSTRUCTOR, UserRole.QUESTION_CREATOR)
  async update(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: Partial<CreateQuestionDto>,
    @Request() req?: any,
  ) {
    try {
      const question = await this.questionRepo.findOneBy({ id });

      if (!question) {
        throw new NotFoundException('Question not found');
      }

      const userRole = this.effectiveRole(req);
      const userCollegeId = req?.user?.collegeId;
      const userId = req?.user?.sub;
      const targetCollegeId = question.collegeId;

      // SUPERADMIN can update any question
      if (userRole === UserRole.QUESTION_CREATOR) {
        // Creator can only update their own question
        if (question.createdBy !== userId) {
          throw new BadRequestException('Cannot edit questions created by other users');
        }
        // Don't give edit option to question Creator after getting approval
        if (question.status === QuestionStatus.APPROVED) {
          throw new BadRequestException('Cannot edit question after it has been approved');
        }
        // Creator can save as DRAFT or submit as PENDING_APPROVAL (default to PENDING_APPROVAL)
        dto.status = dto.status === QuestionStatus.DRAFT ? QuestionStatus.DRAFT : QuestionStatus.PENDING_APPROVAL;
        dto.rejectionReason = undefined;
      } else if (userRole !== UserRole.SUPERADMIN) {
        if (!targetCollegeId) {
          throw new ForbiddenException('This question has no college assignment and can only be updated by SUPERADMIN');
        }

        // ADMIN/INSTRUCTOR can update only within their college.
        if (!this.CollegeFilterService.canAccessCollege(
          userRole,
          userCollegeId,
          targetCollegeId,
        )) {
          throw new ForbiddenException('Cannot update question from different college');
        }
      }

      // If updating a question to APPROVED status and it doesn't have a questionNumber yet, assign one
      if (dto.status === QuestionStatus.APPROVED && !question.questionNumber && !dto.questionNumber) {
        dto.questionNumber = await this.generateQuestionNumber(dto.type || question.type);
      }

      if ((dto.type === QuestionType.MCQ || question.type === QuestionType.MCQ) && dto.correctAnswer) {
        dto.correctAnswer = normalizeMcqLetter(dto.correctAnswer, dto.options || question.options) || dto.correctAnswer;
      }

      const nextType = dto.type || question.type;
      if (nextType !== QuestionType.PQ) {
        dto.allowedLanguages = null as any;
      }

      const nextText = dto.questionText ?? question.questionText;
      const nextCollegeId = question.collegeId ?? undefined;
      await this.assertQuestionIsNew(nextType, nextText, nextCollegeId, id);

      // Sanitize payload to only valid Question entity columns to prevent TypeORM EntityPropertyNotFoundError
      const allowedQuestionKeys = [
        'questionNumber', 'type', 'topicNames', 'difficulty', 'domain',
        'companiesAppeared', 'targetCompanies', 'targetRoles', 'programmingLanguage',
        'recentYearAppearing', 'recentMonthAppearing', 'likesCount', 'bestPracticeFor', 'questionText', 'options',
        'correctAnswer', 'blanks', 'matchingPairs', 'extraRightMatches',
        'jumbledStatements', 'problemStatement', 'inputFormat', 'outputFormat',
        'constraints', 'allowedLanguages', 'testCases', 'codeSnippet',
        'expectedOutput', 'explanation', 'correctCode', 'hints', 'isActive',
        'status', 'createdBy', 'approvedBy', 'rejectionReason', 'collegeId',
      ];

      const updatePayload: Record<string, any> = {};
      for (const key of allowedQuestionKeys) {
        if ((dto as any)[key] !== undefined) {
          updatePayload[key] = (dto as any)[key];
        }
      }

      await this.questionRepo.update(id, updatePayload);
      return this.questionRepo.findOneBy({ id });
    } catch (error) {
      if (error instanceof HttpException) throw error;
      console.error('Error updating question:', error);
      throw new BadRequestException(error.message || 'Failed to update question');
    }
  }

  @Delete(':id')
  @Roles(UserRole.SUPERADMIN, UserRole.ADMIN, UserRole.INSTRUCTOR, UserRole.QUESTION_CREATOR)
  async delete(@Param('id', ParseIntPipe) id: number, @Request() req?: any) {
    const question = await this.questionRepo.findOneBy({ id });

    if (!question) {
      return { message: 'Question not found' };
    }

    const userRole = this.effectiveRole(req);
    const userCollegeId = req?.user?.collegeId;
    const userId = req?.user?.sub;

    if (userRole === UserRole.QUESTION_CREATOR) {
      if (question.createdBy !== userId) {
        throw new BadRequestException('Cannot delete questions created by other users');
      }
      if (question.status === QuestionStatus.APPROVED) {
        throw new BadRequestException('Cannot delete question after it has been approved');
      }
    } else if (userRole !== UserRole.SUPERADMIN) {
      if (!this.CollegeFilterService.canAccessCollege(
        userRole,
        userCollegeId,
        question.collegeId
      )) {
        throw new BadRequestException('Cannot delete question from different college');
      }
    }

    try {
      await this.questionRepo.delete(id);
    } catch (err) {
      // If foreign key constraint or references prevent hard deletion, mark inactive
      await this.questionRepo.update(id, { isActive: false });
    }

    return { success: true, message: 'Question deleted' };
  }
}

