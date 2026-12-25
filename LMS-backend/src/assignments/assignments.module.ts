import { Module } from '@nestjs/common';
import { BatchesModule } from '../batches/batches.module';
import { CompilerModule } from '../compiler/compiler.module';
import { AssignmentsController, QuestionSetsController, StudentWorkController } from './assignments.controller';
import { AssignmentsService } from './assignments.service';
import { PracticeService } from './practice.service';
import { SubmissionsService } from './submissions.service';

@Module({
  imports: [BatchesModule, CompilerModule],
  controllers: [QuestionSetsController, AssignmentsController, StudentWorkController],
  providers: [AssignmentsService, PracticeService, SubmissionsService],
})
export class AssignmentsModule {}
