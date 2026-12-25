import { Body, Controller, Delete, Get, Param, ParseIntPipe, Post, Put, Query, Request, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../common/jwt.guard';
import { Roles } from '../common/roles.decorator';
import { RolesGuard } from '../common/roles.guard';
import { UserRole } from '../entities/user.entity';
import { AddStudentsDto, AttendanceDto, BatchDto, FeedbackDto, PollDto, PollStatusDto, SessionDto, VoteDto } from './batches.dto';
import { BatchesService } from './batches.service';

@Controller('batches')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.INSTRUCTOR, UserRole.ADMIN, UserRole.SUPERADMIN)
export class BatchesController {
  constructor(private readonly service: BatchesService) {}

  @Get()
  list(@Request() req: any) { return this.service.list(req.user); }

  @Get('options')
  options(@Request() req: any, @Query('collegeId') collegeId?: string) {
    return this.service.options(req.user, Number(collegeId) || undefined);
  }

  @Post()
  create(@Request() req: any, @Body() dto: BatchDto) { return this.service.create(req.user, dto); }

  @Get(':id')
  detail(@Request() req: any, @Param('id', ParseIntPipe) id: number) { return this.service.detail(req.user, id); }

  @Put(':id')
  update(@Request() req: any, @Param('id', ParseIntPipe) id: number, @Body() dto: BatchDto) {
    return this.service.update(req.user, id, dto);
  }

  @Delete(':id')
  remove(@Request() req: any, @Param('id', ParseIntPipe) id: number) { return this.service.remove(req.user, id); }

  @Get(':id/candidates')
  candidates(@Request() req: any, @Param('id', ParseIntPipe) id: number, @Query('search') search?: string) {
    return this.service.candidates(req.user, id, typeof search === 'string' ? search : '');
  }

  @Post(':id/students')
  addStudents(@Request() req: any, @Param('id', ParseIntPipe) id: number, @Body() dto: AddStudentsDto) {
    return this.service.addStudents(req.user, id, dto.studentIds);
  }

  @Delete(':id/students/:studentId')
  removeStudent(@Request() req: any, @Param('id', ParseIntPipe) id: number, @Param('studentId', ParseIntPipe) studentId: number) {
    return this.service.removeStudent(req.user, id, studentId);
  }

  @Post(':id/sessions')
  createSession(@Request() req: any, @Param('id', ParseIntPipe) id: number, @Body() dto: SessionDto) {
    return this.service.createSession(req.user, id, dto);
  }

  @Put('sessions/:sessionId')
  updateSession(@Request() req: any, @Param('sessionId', ParseIntPipe) id: number, @Body() dto: SessionDto) {
    return this.service.updateSession(req.user, id, dto);
  }

  @Delete('sessions/:sessionId')
  removeSession(@Request() req: any, @Param('sessionId', ParseIntPipe) id: number) {
    return this.service.removeSession(req.user, id);
  }

  @Get('sessions/:sessionId/attendance')
  attendance(@Request() req: any, @Param('sessionId', ParseIntPipe) id: number) {
    return this.service.attendance(req.user, id);
  }

  @Put('sessions/:sessionId/attendance')
  saveAttendance(@Request() req: any, @Param('sessionId', ParseIntPipe) id: number, @Body() dto: AttendanceDto) {
    return this.service.saveAttendance(req.user, id, dto);
  }

  @Get('sessions/:sessionId/feedback')
  feedback(@Request() req: any, @Param('sessionId', ParseIntPipe) id: number) {
    return this.service.feedback(req.user, id);
  }

  @Get(':id/polls')
  polls(@Request() req: any, @Param('id', ParseIntPipe) id: number) { return this.service.polls(req.user, id); }

  @Post(':id/polls')
  createPoll(@Request() req: any, @Param('id', ParseIntPipe) id: number, @Body() dto: PollDto) {
    return this.service.createPoll(req.user, id, dto);
  }

  @Put('polls/:pollId/status')
  setPollStatus(@Request() req: any, @Param('pollId', ParseIntPipe) id: number, @Body() dto: PollStatusDto) {
    return this.service.setPollStatus(req.user, id, dto.status);
  }

  @Delete('polls/:pollId')
  removePoll(@Request() req: any, @Param('pollId', ParseIntPipe) id: number) {
    return this.service.removePoll(req.user, id);
  }
}

@Controller('student')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.STUDENT)
export class StudentClassesController {
  constructor(private readonly service: BatchesService) {}

  @Get('classes')
  classes(@Request() req: any) { return this.service.myClasses(req.user.sub); }

  @Post('classes/:sessionId/feedback')
  rate(@Request() req: any, @Param('sessionId', ParseIntPipe) id: number, @Body() dto: FeedbackDto) {
    return this.service.rate(req.user.sub, id, dto);
  }

  @Get('polls')
  polls(@Request() req: any) { return this.service.myPolls(req.user.sub); }

  @Post('polls/:pollId/vote')
  vote(@Request() req: any, @Param('pollId', ParseIntPipe) id: number, @Body() dto: VoteDto) {
    return this.service.vote(req.user.sub, id, dto.optionIndex);
  }
}
