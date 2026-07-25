import {
  ArrayMaxSize,
  IsArray,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  MinLength,
} from 'class-validator';

export class RagQueryDto {
  @IsString()
  @MinLength(1)
  @MaxLength(1000)
  query!: string;

  // Optional — restrict retrieval to specific documents instead of the
  // whole Organization knowledge base (used by the compact RAG panel on
  // a Company/Deal page — see AiRagPanel's `documentIds` prop).
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20, { message: 'documentIds cannot exceed 20 entries.' })
  @IsUUID('4', { each: true })
  documentIds?: string[];
}
