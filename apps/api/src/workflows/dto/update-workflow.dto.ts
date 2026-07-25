import { PartialType } from '@nestjs/mapped-types';
import { CreateWorkflowDto } from './create-workflow.dto';

// Every field optional, same validation rules as CreateWorkflowDto when a
// field IS provided — PATCH semantics, identical pattern to every prior
// sprint's Update*Dto. `actions`, when provided, wholesale-replaces the
// Workflow's action list (see WorkflowsRepository.update).
export class UpdateWorkflowDto extends PartialType(CreateWorkflowDto) {}
