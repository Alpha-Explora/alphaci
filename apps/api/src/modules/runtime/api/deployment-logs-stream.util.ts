import {
  clampLogLimit,
  type DeploymentLogsQuery,
} from '../core/deployment-logs.types';

export {
  advanceAppendCursor,
  type AppendCursor,
} from '../application/deployment-logs-append-cursor';

export interface RawDeploymentLogsQuery {
  startTime: string | undefined;
  endTime: string | undefined;
  direction: string | undefined;
  limit: string | undefined;
  type: string | undefined;
  level: string | undefined;
  text: string | undefined;
  instance: string | undefined;
}

export function parseDeploymentLogsQuery(
  raw: RawDeploymentLogsQuery,
): DeploymentLogsQuery {
  const type = parseCommaList(raw.type);
  const level = parseCommaList(raw.level);
  const instance = parseCommaList(raw.instance);
  const rawLimit = raw.limit ? Number(raw.limit) : undefined;

  return {
    ...(raw.startTime ? { startTime: raw.startTime } : {}),
    ...(raw.endTime ? { endTime: raw.endTime } : {}),
    ...(raw.direction === 'forward' ? { direction: 'forward' as const } : {}),
    ...(rawLimit !== undefined && Number.isFinite(rawLimit)
      ? { limit: clampLogLimit(rawLimit) }
      : {}),
    ...(type ? { type } : {}),
    ...(level ? { level } : {}),
    ...(raw.text ? { text: raw.text } : {}),
    ...(instance ? { instance } : {}),
  };
}

function parseCommaList(value: string | undefined): string[] | undefined {
  if (!value) {
    return undefined;
  }
  const items = value
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);

  return items.length ? items : undefined;
}
