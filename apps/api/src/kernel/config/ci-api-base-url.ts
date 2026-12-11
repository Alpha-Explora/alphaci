import type {
  GitHubContentEntry,
  GithubProjectPort,
} from '#kernel/ports/github.port';
import { validateCiApiConnectivity } from './ci-api-connectivity';

const DEFAULT_LOCAL_PLATFORM_BASE_URL = 'http://localhost:4000';
const GITHUB_CALLBACK_PATH = /\/api\/v1\/auth\/github\/callback\/?$/;
const API_V1_PATH = /\/api\/v1\/?$/;
const WORKFLOW_DIRECTORY = '.github/workflows';

function normalizePlatformBaseUrl(value: string): string {
  return value.trim().replace(/\/+$/, '').replace(API_V1_PATH, '');
}

export function resolvePlatformBaseUrl(
  env: NodeJS.ProcessEnv = process.env,
): string {
  const explicit =
    env['PLATFORM_PUBLIC_URL']?.trim() || env['API_PUBLIC_URL']?.trim();

  if (explicit) {
    return normalizePlatformBaseUrl(explicit);
  }

  const callbackUrl = env['GITHUB_CALLBACK_URL']?.trim();
  if (callbackUrl) {
    return normalizePlatformBaseUrl(
      callbackUrl.replace(GITHUB_CALLBACK_PATH, ''),
    );
  }

  return DEFAULT_LOCAL_PLATFORM_BASE_URL;
}

export function isReachableFromGithubRunners(base: string): boolean {
  try {
    validateCiApiConnectivity(base, 'github-hosted');
    return true;
  } catch {
    return false;
  }
}

const ORIGIN = /https?:\/\/[A-Za-z0-9._:[\]-]+/g;
const API_PATH_AFTER = /^\/api\/v1\/ci(?![\w-])/;
const KEYED_VALUE_START =
  /^\s*['"]?(?:ALPHACI_[A-Z0-9_]*_URL|[A-Za-z0-9_-]*api-url)['"]?\s*:\s*['"]?/;
const COMMENT_LINE = /^\s*#/;

export function normalizeOrigin(value: string): string {
  const trimmed = value.trim().replace(/\/+$/, '');
  try {
    const url = new URL(trimmed);
    return `${url.protocol}//${url.host}`.toLowerCase();
  } catch {
    return trimmed.toLowerCase();
  }
}

interface Origin {
  text: string;
  start: number;
  end: number;
}

function originsIn(line: string): Origin[] {
  return [...line.matchAll(ORIGIN)].map((match) => {
    const start = match.index ?? 0;
    return { text: match[0], start, end: start + match[0].length };
  });
}

function apiOriginsIn(line: string): Origin[] {
  const keyed = KEYED_VALUE_START.exec(line);
  const valueStart = keyed ? keyed[0].length : -1;
  return originsIn(line).filter(
    (origin) =>
      origin.start === valueStart ||
      API_PATH_AFTER.test(line.slice(origin.end)),
  );
}

export interface CiApiBaseRewrite {
  content: string;
  staleBases: string[];
}

export function rewriteCiApiBase(
  content: string,
  expectedBase: string,
): CiApiBaseRewrite {
  const expected = expectedBase.trim().replace(/\/+$/, '');
  const expectedKey = normalizeOrigin(expected);
  const lines = content.split('\n');

  const stale = new Map<string, string>();
  for (const line of lines) {
    if (COMMENT_LINE.test(line)) continue;
    for (const origin of apiOriginsIn(line)) {
      const key = normalizeOrigin(origin.text);
      if (key !== expectedKey && !stale.has(key)) {
        stale.set(key, origin.text);
      }
    }
  }
  if (stale.size === 0) {
    return { content, staleBases: [] };
  }

  const rewritten = lines.map((line) => {
    if (COMMENT_LINE.test(line)) return line;
    return line.replace(ORIGIN, (text: string, offset: number) => {
      const next = line.charAt(offset + text.length);
      if (next === '$' || next === '{') return text;
      return stale.has(normalizeOrigin(text)) ? expected : text;
    });
  });

  return { content: rewritten.join('\n'), staleBases: [...stale.values()] };
}

export interface StaleCiWorkflowFile {
  path: string;
  content: string;
  staleBases: string[];
}

export async function findStaleCiWorkflowFiles(
  github: Pick<GithubProjectPort, 'listRepoContents' | 'getFileContent'>,
  accessToken: string,
  repoFullName: string,
  ref: string,
  expectedBase: string,
): Promise<StaleCiWorkflowFile[]> {
  const [owner, repo] = repoFullName.split('/');
  if (!owner || !repo) {
    return [];
  }

  const listing = await github.listRepoContents(
    accessToken,
    repoFullName,
    WORKFLOW_DIRECTORY,
    ref,
  );
  const stale: StaleCiWorkflowFile[] = [];
  for (const entry of listing.entries) {
    if (!isWorkflowFile(entry)) {
      continue;
    }
    const content = await github.getFileContent(
      accessToken,
      owner,
      repo,
      entry.path,
      ref,
    );
    if (content === null) {
      continue;
    }
    const rewrite = rewriteCiApiBase(content, expectedBase);
    if (rewrite.staleBases.length > 0) {
      stale.push({
        path: entry.path,
        content: rewrite.content,
        staleBases: rewrite.staleBases,
      });
    }
  }
  return stale;
}

function isWorkflowFile(entry: GitHubContentEntry): boolean {
  return entry.type === 'file' && /\.ya?ml$/i.test(entry.name);
}
