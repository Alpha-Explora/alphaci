import { z } from 'zod';

export const JsonObjectSchema = z.record(z.string(), z.unknown());

export function parseJson<Schema extends z.ZodType>(
  schema: Schema,
  text: string,
  source: string,
): z.output<Schema> {
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch (cause) {
    throw new TypeError(`${source} is not valid JSON`, { cause });
  }
  return check(schema, value, source);
}

export function jsonColumn<Schema extends z.ZodType>(
  schema: Schema,
  value: unknown,
  column: string,
): z.output<Schema> {
  return typeof value === 'string'
    ? parseJson(schema, value, column)
    : check(schema, value, column);
}

export function parseJsonOrUndefined(text: string): unknown {
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return undefined;
  }
}

export function jsonMessage(text: string): string | undefined {
  const value = parseJsonOrUndefined(text);
  if (typeof value !== 'object' || value === null) return undefined;
  const message = (value as Record<string, unknown>)['message'];
  return typeof message === 'string' ? message : undefined;
}

function check<Schema extends z.ZodType>(
  schema: Schema,
  value: unknown,
  source: string,
): z.output<Schema> {
  const result = schema.safeParse(value);
  if (!result.success) {
    throw new TypeError(
      `${source} does not have the expected shape:\n${z.prettifyError(result.error)}`,
    );
  }
  return result.data;
}
