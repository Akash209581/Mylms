import { Module } from '@nestjs/common';
import { BatchesController, StudentClassesController } from './batches.controller';
import { BatchesService } from './batches.service';

@Module({
  controllers: [BatchesController, StudentClassesController],
  providers: [BatchesService],
  exports: [BatchesService],
})
export class BatchesModule {}
