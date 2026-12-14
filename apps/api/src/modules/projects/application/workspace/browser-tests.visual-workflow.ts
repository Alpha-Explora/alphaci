import { loadYaml } from '../workflows/yaml';

const PLAYWRIGHT_WORKFLOW = 'playwright-e2e.yml';

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function passesAlphaciToken(secrets: unknown): boolean {
  if (secrets === 'inherit') return true;
  if (!isRecord(secrets)) return false;
  const token = secrets['ALPHACI_TOKEN'];
  return typeof token === 'string' && token.trim() !== '';
}

function jobTurnsVisualOn(job: Record<string, unknown>): boolean {
  const inputs = isRecord(job['with']) ? job['with'] : {};
  const apiUrl = inputs['alphaci-api-url'];
  return (
    inputs['visual-baselines'] === true &&
    typeof apiUrl === 'string' &&
    apiUrl.trim() !== '' &&
    passesAlphaciToken(job['secrets'])
  );
}

export function readVisualTestingFlag(
  content: string | null | undefined,
): boolean | null {
  if (content === null || content === undefined || content.trim() === '') {
    return null;
  }
  let parsed: unknown;
  try {
    parsed = loadYaml(content);
  } catch {
    return null;
  }
  if (!isRecord(parsed) || !isRecord(parsed['jobs'])) {
    return null;
  }

  const playwrightJobs = Object.values(parsed['jobs']).filter(
    (job): job is Record<string, unknown> =>
      isRecord(job) &&
      typeof job['uses'] === 'string' &&
      job['uses'].includes(PLAYWRIGHT_WORKFLOW),
  );
  return playwrightJobs.length > 0 && playwrightJobs.every(jobTurnsVisualOn);
}
