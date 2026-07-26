import type {
  CustomFieldsCatalog,
  CustomFieldEntityType,
  CustomFieldType,
} from '@agentcrm/types';
import { CUSTOM_FIELD_ENTITY_TYPES, CUSTOM_FIELD_TYPES } from '@agentcrm/types';

/** `GET /admin/custom-fields-catalog` — static reference data (no
 * database read at all) so the frontend's "create a custom field" form
 * doesn't hard-code the entity/field-type lists a second time. */
export class CustomFieldsCatalogResponseDto implements CustomFieldsCatalog {
  entityTypes!: CustomFieldEntityType[];
  fieldTypes!: CustomFieldType[];

  static build(): CustomFieldsCatalogResponseDto {
    const dto = new CustomFieldsCatalogResponseDto();
    dto.entityTypes = [...CUSTOM_FIELD_ENTITY_TYPES];
    dto.fieldTypes = [...CUSTOM_FIELD_TYPES];
    return dto;
  }
}
