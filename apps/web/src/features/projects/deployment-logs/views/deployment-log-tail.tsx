'use client';

import type {
  DeploymentLogFocus,
  LogWindow,
} from '../model/deployment-logs-types';
import { formatLogTime } from '../model/log-format';
import { quietAgo, quietSince } from '../model/log-quiet';
import { useDeploymentLogsViewModel } from '../view-models/use-deployment-logs-view-model';
import { useMinuteClock } from '../view-models/use-minute-clock';
import {
  ErrorsChip,
  LogBody,
  LogSourceBadge,
  TimeZoneLabel,
} from './log-parts';

export interface DeploymentLogTailProps {
  projectId: string;
  targetId: string;
  logWindow: LogWindow;
  providerLabel: string;
  offline?: boolean;
  onOpenFullLogs?: (focus: DeploymentLogFocus) => void;
}

function QuietNote({ since, now }: Readonly<{ since: string; now: number }>) {
  return (
    <p className="deploy-logs-tail__quiet">
      No new lines since {formatLogTime(since)}, {quietAgo(since, now)}. The
      service may be asleep: a free instance stops after 15 minutes without
      traffic and starts again on the next request.
    </p>
  );
}

export function DeploymentLogTail({
  projectId,
  targetId,
  logWindow,
  providerLabel,
  offline = false,
  onOpenFullLogs,
}: Readonly<DeploymentLogTailProps>) {
  const vm = useDeploymentLogsViewModel({
    projectId,
    targetId,
    window: logWindow,
  });
  const now = useMinuteClock();
  const since =
    !offline && vm.source === 'live' && logWindow.endTime === null
      ? quietSince(vm.lines, now)
      : null;

  return (
    <section
      aria-label={`${providerLabel} deploy logs`}
      className="deploy-logs-tail"
    >
      <div className="deploy-logs-tail__bar">
        {offline ? null : <LogSourceBadge source={vm.source} tail={vm.tail} />}
        <ErrorsChip vm={vm} />
        <TimeZoneLabel at={vm.lines[0]?.timestamp ?? null} />
        <span aria-hidden="true" className="deploy-logs-tail__spacer" />
        {onOpenFullLogs ? (
          <button
            className="deploy-logs-tail__open"
            onClick={() => onOpenFullLogs({ targetId, window: logWindow })}
            type="button"
          >
            Open full logs
          </button>
        ) : null}
      </div>
      <div className="deploy-logs__body">
        <LogBody
          label="Deploy log lines"
          providerLabel={providerLabel}
          vm={vm}
        />
      </div>
      {since ? <QuietNote since={since} now={now} /> : null}
    </section>
  );
}
