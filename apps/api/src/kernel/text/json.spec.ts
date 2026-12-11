import { z } from 'zod';

import { JsonObjectSchema, jsonColumn, parseJson } from './json';

describe('parseJson', () => {
  it('returns the parsed value when it matches the schema', () => {
    expect(parseJson(JsonObjectSchema, '{"a":1}', 'source')).toEqual({ a: 1 });
  });

  it('names the source when the text is not JSON', () => {
    expect(() => parseJson(JsonObjectSchema, '{', 'MAP_JSON')).toThrow(
      'MAP_JSON is not valid JSON',
    );
  });

  it('names the source when the value has the wrong shape', () => {
    expect(() => parseJson(JsonObjectSchema, 'null', 'MAP_JSON')).toThrow(
      'MAP_JSON does not have the expected shape',
    );
  });
});

describe('jsonColumn', () => {
  const Findings = z.array(z.object({ code: z.string() }));

  it('accepts a column pg already parsed', () => {
    expect(jsonColumn(Findings, [{ code: 'a' }], 't.c')).toEqual([
      { code: 'a' },
    ]);
  });

  it('parses a column that arrived as JSON text', () => {
    expect(jsonColumn(Findings, '[{"code":"a"}]', 't.c')).toEqual([
      { code: 'a' },
    ]);
  });

  it('fails on a stored value of the wrong shape, naming the column', () => {
    expect(() => jsonColumn(Findings, [{ code: 1 }], 't.c')).toThrow(
      't.c does not have the expected shape',
    );
  });
});
