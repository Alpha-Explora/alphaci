import { defaultMetadataStorage } from 'class-transformer/cjs/storage.js';
import { getMetadataStorage } from 'class-validator';
import type { ValidationMetadata } from 'class-validator/types/metadata/ValidationMetadata.js';

export interface PropertySchema {
  $ref?: string;
  type?: string;
  format?: string;
  enum?: unknown[];
  pattern?: string;
  minimum?: number;
  maximum?: number;
  minLength?: number;
  maxLength?: number;
  minItems?: number;
  maxItems?: number;
  uniqueItems?: boolean;
  items?: PropertySchema;
}

export interface DtoSchema {
  type: 'object';
  properties: Record<string, PropertySchema>;
  required?: string[];
}

type DtoClass = abstract new (...args: never[]) => unknown;
type Rule = (constraints: readonly unknown[]) => PropertySchema;

const VALUE_RULES: Readonly<Record<string, Rule>> = {
  isString: () => ({ type: 'string' }),
  isBoolean: () => ({ type: 'boolean' }),
  isInt: () => ({ type: 'integer' }),
  isNumber: () => ({ type: 'number' }),
  isPositive: () => ({ minimum: 1 }),
  isObject: () => ({ type: 'object' }),
  isUuid: () => ({ type: 'string', format: 'uuid' }),
  isIso8601: () => ({ type: 'string', format: 'date-time' }),
  isIn: ([values]) => ({ enum: [...(values as readonly unknown[])] }),
  matches: ([pattern]) => ({
    type: 'string',
    pattern: (pattern as RegExp).source,
  }),
  min: ([value]) => ({ minimum: Number(value) }),
  max: ([value]) => ({ maximum: Number(value) }),
  minLength: ([value]) => ({ minLength: Number(value) }),
  maxLength: ([value]) => ({ maxLength: Number(value) }),
};

const LIST_RULES: Readonly<Record<string, Rule>> = {
  isArray: () => ({}),
  arrayMinSize: ([value]) => ({ minItems: Number(value) }),
  arrayMaxSize: ([value]) => ({ maxItems: Number(value) }),
  arrayUnique: () => ({ uniqueItems: true }),
};

function applyRules(
  rules: Readonly<Record<string, Rule>>,
  checks: readonly ValidationMetadata[],
): PropertySchema {
  return Object.assign(
    {},
    ...checks.map((check) =>
      rules[check.name ?? '']?.((check.constraints ?? []) as unknown[]),
    ),
  ) as PropertySchema;
}

function nestedClass(
  dto: DtoClass,
  property: string,
  checks: readonly ValidationMetadata[],
): DtoClass | null {
  if (!checks.some(({ type }) => type === 'nestedValidation')) return null;
  const type = defaultMetadataStorage.findTypeMetadata(dto, property);
  return (type?.typeFunction?.() as DtoClass | undefined) ?? null;
}

function propertySchema(
  dto: DtoClass,
  property: string,
  checks: readonly ValidationMetadata[],
): PropertySchema {
  const nested = nestedClass(dto, property, checks);
  const value = nested
    ? { $ref: `#/components/schemas/${nested.name}` }
    : applyRules(VALUE_RULES, checks);
  const isList = checks.some(
    ({ each, name }) => each || (name ?? '') in LIST_RULES,
  );
  return isList
    ? { type: 'array', ...applyRules(LIST_RULES, checks), items: value }
    : value;
}

function checksByProperty(dto: DtoClass): Map<string, ValidationMetadata[]> {
  const checks = new Map<string, ValidationMetadata[]>();
  for (const check of getMetadataStorage().getTargetValidationMetadatas(
    dto,
    '',
    true,
    false,
  )) {
    const known = checks.get(check.propertyName);
    if (known) known.push(check);
    else checks.set(check.propertyName, [check]);
  }
  return checks;
}

function dtoSchema(dto: DtoClass): DtoSchema {
  const byProperty = checksByProperty(dto);
  const required = [...byProperty]
    .filter(
      ([, checks]) =>
        !checks.some(({ type }) => type === 'conditionalValidation'),
    )
    .map(([property]) => property);
  return {
    type: 'object',
    properties: Object.fromEntries(
      [...byProperty].map(([property, checks]) => [
        property,
        propertySchema(dto, property, checks),
      ]),
    ),
    ...(required.length > 0 ? { required } : {}),
  };
}

export function dtoSchemas(): Record<string, DtoSchema> {
  const classes = (
    getMetadataStorage() as unknown as {
      validationMetadatas: ReadonlyMap<DtoClass, unknown>;
    }
  ).validationMetadatas.keys();
  return Object.fromEntries(
    [...classes].map((dto) => [dto.name, dtoSchema(dto)]),
  );
}
