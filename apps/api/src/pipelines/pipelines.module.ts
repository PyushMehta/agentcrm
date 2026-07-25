import { forwardRef, Module } from '@nestjs/common';
import { PipelinesController } from './pipelines.controller';
import { StagesController } from './stages.controller';
import { PipelinesService } from './pipelines.service';
import { StagesService } from './stages.service';
import { PipelinesRepository } from './pipelines.repository';
import { StagesRepository } from './stages.repository';
import { DealsModule } from '../deals/deals.module';

@Module({
  // forwardRef: DealsModule imports PipelinesModule right back (a Deal
  // needs to verify its pipelineId/stageId belong to the caller's
  // Organization and look up the destination Stage's isWon/isLost
  // flags) — see the "why" note on PipelinesService/DealsService,
  // structurally identical to Sprint 3's Contacts↔Companies forwardRef.
  imports: [forwardRef(() => DealsModule)],
  controllers: [PipelinesController, StagesController],
  providers: [
    PipelinesService,
    StagesService,
    PipelinesRepository,
    StagesRepository,
  ],
  // Exported so DealsModule can inject PipelinesService/StagesService —
  // only the Services, never the Repositories, preserving "one
  // Repository per table" across the module boundary.
  exports: [PipelinesService, StagesService],
})
export class PipelinesModule {}
