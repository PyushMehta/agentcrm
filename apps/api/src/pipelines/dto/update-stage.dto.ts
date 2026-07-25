import { PartialType } from '@nestjs/mapped-types';
import { CreateStageDto } from './create-stage.dto';

// Every field optional. Supplying `order` triggers a full reorder of the
// Stage's siblings — see StagesService.reorder.
export class UpdateStageDto extends PartialType(CreateStageDto) {}
