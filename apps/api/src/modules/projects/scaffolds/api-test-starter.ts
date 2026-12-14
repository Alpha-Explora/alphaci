import type { ScaffoldFile } from './scaffold-file';

export const API_TEST_COLLECTION_PATH = 'tests/api';
export const API_TEST_SMOKE_FOLDER = 'smoke';

export function buildApiTestCollection(serviceName: string): string {
  return [
    '{',
    '  "version": "1",',
    `  "name": "${serviceName}",`,
    '  "type": "collection"',
    '}',
    '',
  ].join('\n');
}

export function buildApiTestHealthRequest(
  serviceName: string,
  healthPath: string,
): string {
  return [
    'meta {',
    '  name: Health',
    '  type: http',
    '  seq: 1',
    '}',
    '',
    'get {',
    `  url: {{BASE_URL}}${healthPath}`,
    '}',
    '',
    'assert {',
    '  res.status: eq 200',
    '  res.body.status: eq ok',
    '}',
    '',
    'tests {',
    '  test("reports the service it is", function() {',
    `    expect(res.body.service).to.equal("${serviceName}");`,
    '  });',
    '',
    '  // A deployment answering at all is not the same as the right one',
    '  // answering. Without this, a stale service on the same URL passes.',
    '  test("answers as json", function() {',
    '    expect(res.headers["content-type"]).to.contain("application/json");',
    '  });',
    '}',
    '',
  ].join('\n');
}

export function buildApiTestStarterFiles(
  serviceName: string,
  healthPath: string,
  directory = '',
): ScaffoldFile[] {
  const root = `${directory ? `${directory}/` : ''}${API_TEST_COLLECTION_PATH}`;
  return [
    {
      path: `${root}/bruno.json`,
      content: buildApiTestCollection(serviceName),
    },
    {
      path: `${root}/${API_TEST_SMOKE_FOLDER}/health.bru`,
      content: buildApiTestHealthRequest(serviceName, healthPath),
    },
  ];
}
