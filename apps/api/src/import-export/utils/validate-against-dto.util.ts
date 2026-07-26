import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';

export interface DtoFieldError {
  field: string;
  reason: string;
}

export interface DtoValidationResult<T> {
  isValid: boolean;
  instance: T;
  errors: DtoFieldError[];
}

/**
 * Runs a plain object through the EXACT SAME validation
 * `CreateContactDto`/`CreateCompanyDto`/`CreateDealDto` already enforce
 * at the REST boundary — the brief's "no parallel validation logic."
 * `whitelist`/`forbidNonWhitelisted` match `main.ts`'s global
 * `ValidationPipe` options exactly, so an imported row is rejected for
 * an unmapped/unknown field the same way a malformed API request body
 * would be; `enableImplicitConversion` matches
 * `transformOptions.enableImplicitConversion` there too, so
 * `"75"` → `75` for a numeric field works identically to a real request.
 */
export async function validateAgainstDto<T extends object>(
  dtoClass: new () => T,
  plain: Record<string, unknown>,
): Promise<DtoValidationResult<T>> {
  const instance = plainToInstance(dtoClass, plain, {
    enableImplicitConversion: true,
  });

  const validationErrors = await validate(instance as object, {
    whitelist: true,
    forbidNonWhitelisted: true,
  });

  const errors: DtoFieldError[] = validationErrors.map((error) => ({
    field: error.property,
    reason: Object.values(error.constraints ?? {}).join('; ') || 'is invalid.',
  }));

  return { isValid: errors.length === 0, instance, errors };
}
