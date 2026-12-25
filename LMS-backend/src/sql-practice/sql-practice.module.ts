import { Body, Controller, Delete, Get, Module, Param, ParseIntPipe, Post, Put, Request, UseGuards } from '@nestjs/common';
import { BatchesModule } from '../batches/batches.module';
import { JwtAuthGuard } from '../common/jwt.guard';
import { Roles } from '../common/roles.decorator';
import { RolesGuard } from '../common/roles.guard';
import { UserRole } from '../entities/user.entity';
import { SqlQueryDto, SqlQuestionDto } from './sql-practice.dto';
import { SqlPracticeService } from './sql-practice.service';

@Controller('sql-questions')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.INSTRUCTOR, UserRole.ADMIN, UserRole.SUPERADMIN)
export class SqlQuestionsController {
  constructor(private readonly service: SqlPracticeService) {}

  @Get() list(@Request() req: any) { return this.service.list(req.user); }
  @Get(':id') get(@Request() req: any, @Param('id', ParseIntPipe) id: number) { return this.service.get(req.user, id); }
  @Post() create(@Request() req: any, @Body() dto: SqlQuestionDto) { return this.service.save(req.user, dto); }
  @Put(':id') update(@Request() req: any, @Param('id', ParseIntPipe) id: number, @Body() dto: SqlQuestionDto) { return this.service.save(req.user, dto, id); }
  @Delete(':id') remove(@Request() req: any, @Param('id', ParseIntPipe) id: number) { return this.service.remove(req.user, id); }
}

@Controller('student/sql')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.STUDENT)
export class StudentSqlController {
  constructor(private readonly service: SqlPracticeService) {}

  @Get() list(@Request() req: any) { return this.service.listForStudent(req.user); }
  @Get(':id') open(@Request() req: any, @Param('id', ParseIntPipe) id: number) { return this.service.open(req.user, id); }
  @Post(':id/run') run(@Request() req: any, @Param('id', ParseIntPipe) id: number, @Body() dto: SqlQueryDto) { return this.service.run(req.user, id, dto); }
  @Post(':id/submit') submit(@Request() req: any, @Param('id', ParseIntPipe) id: number, @Body() dto: SqlQueryDto) { return this.service.submit(req.user, id, dto); }
}

@Module({
  imports: [BatchesModule],
  controllers: [SqlQuestionsController, StudentSqlController],
  providers: [SqlPracticeService],
})
export class SqlPracticeModule {}
