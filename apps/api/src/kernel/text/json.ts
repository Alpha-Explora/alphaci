import { z } from 'zod';

/** Any JSON object: the shape of a metadata, settings or summary column. */
export const JsonObjectSchema = z.record(z.string(), z.unknown());

/**
 * JSON text from outside this process (a file, an environment variable, a
 * response body, a repository's file), checked against `schema`. Throws a
 * TypeError naming `source` when the text is not JSON or does not match, so a
 * bad value fails where it enters instead of where a field is first read.
 */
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

/**
 * A json/jsonb column. pg returns it parsed, or as JSON text when the query
 * casts it to text, so both arrive here and leave checked against `schema`.
 */
export function jsonColumn<Schema extends z.ZodType>(
  schema: Schema,
  value: unknown,
  column: string,
): z.output<Schema> {
  return typeof value === 'string'
    ? parseJson(schema, value, column)
    : check(schema, value, column);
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
