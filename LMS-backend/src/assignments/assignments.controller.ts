import { Body, Controller, Delete, Get, Param, ParseIntPipe, Post, Put, Query, Request, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../common/jwt.guard';
import { Roles } from '../common/roles.decorator';
import { RolesGuard } from '../common/roles.guard';
import { UserRole } from '../entities/user.entity';
import { ChoiceDto, CodeDto, CreateAssignmentDto, EditAssignmentDto, PracticeCheckDto, QuestionFilterDto, QuestionSetDto } from './assignments.dto';
import { AssignmentsService } from './assignments.service';
import { PracticeService } from './practice.service';
import { SubmissionsService } from './submissions.service';

const Id = (name = 'id') => Param(name, ParseIntPipe);

@Controller('question-sets')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.INSTRUCTOR, UserRole.ADMIN, UserRole.SUPERADMIN)
export class QuestionSetsController {
  constructor(private readonly service: AssignmentsService) {}

  @Get() list(@Request() req: any) { return this.service.sets(req.user); }
  @Get('questions') pick(@Request() req: any, @Query() filter: QuestionFilterDto) { return this.service.pick(req.user, filter); }
  @Get(':id') get(@Request() req: any, @Id() id: number) { return this.service.set(req.user, id); }
  @Post() create(@Request() req: any, @Body() dto: QuestionSetDto) { return this.service.saveSet(req.user, dto); }
  @Put(':id') update(@Request() req: any, @Id() id: number, @Body() dto: QuestionSetDto) { return this.service.saveSet(req.user, dto, id); }
  @Delete(':id') remove(@Request() req: any, @Id() id: number) { return this.service.removeSet(req.user, id); }
}

@Controller('batches')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.INSTRUCTOR, UserRole.ADMIN, UserRole.SUPERADMIN)
export class AssignmentsController {
  constructor(private readonly service: AssignmentsService) {}

  @Get(':id/assignments') list(@Request() req: any, @Id() id: number) { return this.service.list(req.user, id); }
  @Post(':id/assignments') create(@Request() req: any, @Id() id: number, @Body() dto: CreateAssignmentDto) { return this.service.create(req.user, id, dto); }
  @Get('assignments/:assignmentId/report') report(@Request() req: any, @Id('assignmentId') id: number) { return this.service.report(req.user, id); }
  @Get('assignments/:assignmentId/students/:studentId') work(@Request() req: any, @Id('assignmentId') id: number, @Id('studentId') studentId: number) {
    return this.service.studentWork(req.user, id, studentId);
  }
  @Put('assignments/:assignmentId') update(@Request() req: any, @Id('assignmentId') id: number, @Body() dto: EditAssignmentDto) { return this.service.update(req.user, id, dto); }
  @Delete('assignments/:assignmentId') remove(@Request() req: any, @Id('assignmentId') id: number) { return this.service.remove(req.user, id); }
}

@Controller('student')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.STUDENT)
export class StudentWorkController {
  constructor(
    private readonly assignments: AssignmentsService,
    private readonly practice: PracticeService,
    private readonly submissions: SubmissionsService,
  ) {}

  @Get('assignments') mine(@Request() req: any) { return this.assignments.mine(req.user.sub); }
  @Get('assignments/:id') open(@Request() req: any, @Id() id: number) { return this.assignments.open(req.user.sub, id); }
  @Post('assignments/:id/questions/:questionId/answer')
  answer(@Request() req: any, @Id() id: number, @Id('questionId') questionId: number, @Body() dto: ChoiceDto) {
    return this.assignments.answer(req.user.sub, id, questionId, dto.selected);
  }
  @Post('assignments/:id/questions/:questionId/code')
  code(@Request() req: any, @Id() id: number, @Id('questionId') questionId: number, @Body() dto: CodeDto) {
    return this.assignments.code(req.user.sub, id, questionId, dto);
  }
  @Get('assignments/:id/questions/:questionId/history')
  history(@Request() req: any, @Id() id: number, @Id('questionId') questionId: number) {
    return this.assignments.history(req.user.sub, id, questionId);
  }

  @Get('submissions/:id') submission(@Request() req: any, @Id() id: number) { return this.submissions.mine(req.user.sub, id); }

  @Get('practice/filters') filters(@Request() req: any, @Query() f: QuestionFilterDto) { return this.practice.filters(req.user.collegeId, f.kind || 'MCQ'); }
  @Get('practice/mcq') mcq(@Request() req: any, @Query() f: QuestionFilterDto) { return this.practice.mcq(req.user.collegeId, f); }
  @Post('practice/mcq/check') check(@Request() req: any, @Body() dto: PracticeCheckDto) { return this.practice.check(req.user.sub, req.user.collegeId, dto); }
  @Get('practice/coding') coding(@Request() req: any, @Query() f: QuestionFilterDto) { return this.practice.coding(req.user.sub, req.user.collegeId, f); }
  @Get('practice/coding/:id') question(@Request() req: any, @Id() id: number) { return this.practice.question(req.user.collegeId, id); }
  @Post('practice/coding/:id/code') submit(@Request() req: any, @Id() id: number, @Body() dto: CodeDto) {
    return this.practice.submit(req.user.sub, req.user.collegeId, id, dto);
  }
  @Get('practice/coding/:id/history') practiceHistory(@Request() req: any, @Id() id: number) { return this.practice.history(req.user.sub, id); }
}
