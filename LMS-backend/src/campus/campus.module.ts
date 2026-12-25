import { Module } from '@nestjs/common';
import { BatchesModule } from '../batches/batches.module';
import { CampusController, StudentCampusController, SupportController } from './campus.controller';
import { CampusService } from './campus.service';

@Module({
  imports: [BatchesModule],
  controllers: [CampusController, SupportController, StudentCampusController],
  providers: [CampusService],
})
export class CampusModule {}
