import type { DeploymentLogLine } from '../core/deployment-logs.types';

export interface AppendCursor {
  time: string;
  idsAtTime: ReadonlySet<string>;
}

export function advanceAppendCursor(
  cursor: AppendCursor | null,
  logs: readonly DeploymentLogLine[],
): { cursor: AppendCursor | null; appended: DeploymentLogLine[] } {
  const appended: DeploymentLogLine[] = [];
  let time = cursor?.time ?? null;
  let idsAtTime = new Set(cursor?.idsAtTime ?? []);

  for (const line of logs) {
    if (line.timestamp === time) {
      if (idsAtTime.has(line.id)) {
        continue;
      }
      idsAtTime.add(line.id);
    } else {
      time = line.timestamp;
      idsAtTime = new Set([line.id]);
    }
    appended.push(line);
  }

  return {
    cursor: time ? { time, idsAtTime } : cursor,
    appended,
  };
}
