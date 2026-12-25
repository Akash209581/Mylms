import { Body, Controller, Delete, Get, Param, ParseIntPipe, Post, Put, Query, Request, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../common/jwt.guard';
import { Roles } from '../common/roles.decorator';
import { RolesGuard } from '../common/roles.guard';
import { UserRole } from '../entities/user.entity';
import { JobDto, MessageDto, NoteDto, ProjectDto, TicketDto, TicketStatusDto } from './campus.dto';
import { CampusService } from './campus.service';

const Id = (name = 'id') => Param(name, ParseIntPipe);

@Controller()
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.INSTRUCTOR, UserRole.ADMIN, UserRole.SUPERADMIN)
export class CampusController {
  constructor(private readonly service: CampusService) {}

  @Get('batches/:id/notes') notes(@Request() req: any, @Id() id: number) { return this.service.notes(req.user, id); }
  @Post('batches/:id/notes') addNote(@Request() req: any, @Id() id: number, @Body() dto: NoteDto) { return this.service.saveNote(req.user, id, dto); }
  @Put('batches/:id/notes/:noteId') editNote(@Request() req: any, @Id() id: number, @Id('noteId') noteId: number, @Body() dto: NoteDto) { return this.service.saveNote(req.user, id, dto, noteId); }
  @Delete('batches/:id/notes/:noteId') removeNote(@Request() req: any, @Id() id: number, @Id('noteId') noteId: number) { return this.service.removeNote(req.user, id, noteId); }
  @Get('batches/:id/portfolios') portfolios(@Request() req: any, @Id() id: number) { return this.service.portfolios(req.user, id); }

  @Get('jobs') jobs(@Request() req: any) { return this.service.jobs(req.user); }
  @Post('jobs') addJob(@Request() req: any, @Body() dto: JobDto) { return this.service.saveJob(req.user, dto); }
  @Put('jobs/:id') editJob(@Request() req: any, @Id() id: number, @Body() dto: JobDto) { return this.service.saveJob(req.user, dto, id); }
  @Delete('jobs/:id') removeJob(@Request() req: any, @Id() id: number) { return this.service.removeJob(req.user, id); }
}

@Controller('support')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.ADMIN, UserRole.SUPERADMIN)
export class SupportController {
  constructor(private readonly service: CampusService) {}

  @Get() list(@Request() req: any, @Query('status') status?: string) { return this.service.tickets(req.user, status); }
  @Get(':id') thread(@Request() req: any, @Id() id: number) { return this.service.staffThread(req.user, id); }
  @Post(':id/reply') reply(@Request() req: any, @Id() id: number, @Body() dto: MessageDto) { return this.service.staffReply(req.user, id, dto); }
  @Put(':id/status') status(@Request() req: any, @Id() id: number, @Body() dto: TicketStatusDto) { return this.service.setTicketStatus(req.user, id, dto.status); }
}

@Controller('student')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.STUDENT)
export class StudentCampusController {
  constructor(private readonly service: CampusService) {}

  @Get('notes') notes(@Request() req: any) { return this.service.myNotes(req.user.sub); }
  @Get('jobs') jobs(@Request() req: any) { return this.service.openJobs(req.user.collegeId); }

  @Get('support') tickets(@Request() req: any) { return this.service.myTickets(req.user.sub); }
  @Post('support') raise(@Request() req: any, @Body() dto: TicketDto) { return this.service.raiseTicket(req.user, dto); }
  @Get('support/:id') thread(@Request() req: any, @Id() id: number) { return this.service.myThread(req.user.sub, id); }
  @Post('support/:id/reply') reply(@Request() req: any, @Id() id: number, @Body() dto: MessageDto) { return this.service.studentReply(req.user, id, dto); }

  @Get('projects') projects(@Request() req: any) { return this.service.projects(req.user.sub); }
  @Post('projects') addProject(@Request() req: any, @Body() dto: ProjectDto) { return this.service.saveProject(req.user.sub, dto); }
  @Put('projects/:id') editProject(@Request() req: any, @Id() id: number, @Body() dto: ProjectDto) { return this.service.saveProject(req.user.sub, dto, id); }
  @Delete('projects/:id') removeProject(@Request() req: any, @Id() id: number) { return this.service.removeProject(req.user.sub, id); }
}
