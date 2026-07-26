import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  CustomFieldsRepository,
  type CreateCustomFieldData,
} from './repositories/custom-fields.repository';
import { CreateCustomFieldDto } from './dto/create-custom-field.dto';
import { UpdateCustomFieldDto } from './dto/update-custom-field.dto';
import { QueryCustomFieldsDto } from './dto/query-custom-fields.dto';
import { CustomFieldResponseDto } from './dto/custom-field-response.dto';
import { PaginatedCustomFieldsResponseDto } from './dto/paginated-custom-fields-response.dto';
import { buildZodSchema } from './utils/build-zod-schema.util';

// The brief's own stated trade-off: "Search/filter is limited, not
// unlimited... 50 custom fields per entity type, 100 total per
// Organization." See README.md "Custom Fields §Performance
// considerations" for why — a JSONB column has no per-key index, so an
// unbounded number of fields would make every custom-field-aware query
// (export, the dynamic form) do unbounded work.
const MAX_FIELDS_PER_ENTITY_TYPE = 50;
const MAX_FIELDS_PER_ORGANIZATION = 100;

/**
 * Owns CustomField DEFINITION business rules — creating, updating,
 * soft-deleting, and listing the admin-managed metadata that describes
 * what a custom field IS (its type and constraints), as distinct from
 * `CustomFieldValidator` (validators/custom-field.validator.ts), which
 * validates a specific entity's custom field VALUES against those
 * definitions. Every method takes `organizationId` explicitly and
 * passes it straight through to the Repository, identical enforcement
 * pattern to every other Service in this codebase.
 */
@Injectable()
export class CustomFieldsService {
  constructor(
    private readonly customFieldsRepository: CustomFieldsRepository,
  ) {}

  async createCustomField(
    organizationId: string,
    dto: CreateCustomFieldDto,
  ): Promise<CustomFieldResponseDto> {
    if (dto.type === 'SELECT' && (!dto.options || dto.options.length === 0)) {
      throw new BadRequestException(
        'A SELECT custom field requires at least one option.',
      );
    }

    const [perEntityCount, perOrgCount] = await Promise.all([
      this.customFieldsRepository.countActive(organizationId, dto.entityType),
      this.customFieldsRepository.countActive(organizationId),
    ]);
    if (perEntityCount >= MAX_FIELDS_PER_ENTITY_TYPE) {
      throw new BadRequestException(
        `This organization already has the maximum of ${MAX_FIELDS_PER_ENTITY_TYPE} custom fields for ${dto.entityType}.`,
      );
    }
    if (perOrgCount >= MAX_FIELDS_PER_ORGANIZATION) {
      throw new BadRequestException(
        `This organization already has the maximum of ${MAX_FIELDS_PER_ORGANIZATION} custom fields.`,
      );
    }

    if (dto.defaultValue !== undefined) {
      this.assertDefaultValueValid(dto.type, dto.defaultValue, dto.options);
    }

    const data: CreateCustomFieldData = {
      organizationId,
      name: dto.name,
      label: dto.label,
      description: dto.description,
      entityType: dto.entityType,
      type: dto.type,
      required: dto.required,
      minLength: dto.minLength,
      maxLength: dto.maxLength,
      minValue: dto.minValue,
      maxValue: dto.maxValue,
      options: dto.options,
      defaultValue: dto.defaultValue,
      displayOrder: dto.displayOrder,
      helpText: dto.helpText,
    };
    const created = await this.customFieldsRepository.create(data);
    return CustomFieldResponseDto.fromEntity(created);
  }

  async getCustomField(
    id: string,
    organizationId: string,
  ): Promise<CustomFieldResponseDto> {
    const field = await this.customFieldsRepository.findById(
      id,
      organizationId,
    );
    if (!field) {
      throw new NotFoundException(`Custom field ${id} was not found.`);
    }
    return CustomFieldResponseDto.fromEntity(field);
  }

  async getCustomFields(
    organizationId: string,
    query: QueryCustomFieldsDto,
  ): Promise<PaginatedCustomFieldsResponseDto> {
    const { items, total } =
      await this.customFieldsRepository.findManyPaginated(
        organizationId,
        query.entityType,
        query.page,
        query.limit,
      );
    return PaginatedCustomFieldsResponseDto.build(
      items.map((item) => CustomFieldResponseDto.fromEntity(item)),
      total,
      query.page,
      query.limit,
    );
  }

  async updateCustomField(
    id: string,
    organizationId: string,
    dto: UpdateCustomFieldDto,
  ): Promise<CustomFieldResponseDto> {
    const existing = await this.customFieldsRepository.findById(
      id,
      organizationId,
    );
    if (!existing) {
      throw new NotFoundException(`Custom field ${id} was not found.`);
    }

    if (
      existing.type === 'SELECT' &&
      dto.options !== undefined &&
      dto.options.length === 0
    ) {
      throw new BadRequestException(
        'A SELECT custom field requires at least one option.',
      );
    }

    if (dto.defaultValue !== undefined) {
      this.assertDefaultValueValid(
        existing.type,
        dto.defaultValue,
        dto.options ?? (existing.options as string[] | null) ?? undefined,
      );
    }

    const updated = await this.customFieldsRepository.update(id, {
      label: dto.label,
      description: dto.description,
      required: dto.required,
      minLength: dto.minLength,
      maxLength: dto.maxLength,
      minValue: dto.minValue,
      maxValue: dto.maxValue,
      options: dto.options,
      defaultValue: dto.defaultValue,
      displayOrder: dto.displayOrder,
      helpText: dto.helpText,
    });
    return CustomFieldResponseDto.fromEntity(updated);
  }

  /** Soft-delete only — see CustomField's schema comment. Any Contact/
   * Company/Deal that already has a value under this field's `name`
   * keeps it in its `customFields` JSON untouched; the frontend simply
   * stops rendering an input for a definition it can no longer fetch
   * (see README.md "Custom Fields §Orphaned data"). */
  async deleteCustomField(id: string, organizationId: string): Promise<void> {
    const existing = await this.customFieldsRepository.findById(
      id,
      organizationId,
    );
    if (!existing) {
      throw new NotFoundException(`Custom field ${id} was not found.`);
    }
    await this.customFieldsRepository.softDelete(id);
  }

  /** A bad `defaultValue` would otherwise only surface the first time
   * some OTHER record's create/update tries to apply it (via
   * `CustomFieldValidator`'s "fill in the default for a required-but-
   * missing field" sweep) — validating it here, once, at definition
   * time, catches the mistake immediately instead of on a random later
   * request. */
  private assertDefaultValueValid(
    type: CreateCustomFieldDto['type'],
    defaultValue: string,
    options?: string[],
  ): void {
    const result = buildZodSchema({
      type,
      minLength: null,
      maxLength: null,
      minValue: null,
      maxValue: null,
      options: options ?? null,
    }).safeParse(defaultValue);
    if (!result.success) {
      throw new BadRequestException(
        `defaultValue is invalid for type ${type}: ${result.error.issues.map((i) => i.message).join('; ')}`,
      );
    }
  }
}
