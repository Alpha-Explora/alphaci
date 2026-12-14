'use client';

import { useEffect, useRef, useState } from 'react';

import { playwrightLiveRepository } from '../../data/playwright-live-repository';
import {
  applyLiveReads,
  liveConfirmationMode,
  liveKeepPolling,
  LIVE_DISPATCH_GRACE_MS,
  LIVE_POLL_INTERVAL_MS,
  LIVE_POLL_MAX_MS,
  type LiveConfirmationMode,
  type LiveRead,
  type LiveRound,
  type LiveRuns,
} from '../../model/playwright-live-rules';
import { errorStatus } from '../../model/wire-readers';
import { usePageVisible } from './use-page-visible';

export interface LiveRepository {
  projectId: string;
  name: string;
}

export interface PlaywrightLiveViewModel {
  supported: boolean | null;
  runs: LiveRuns;
  awaiting: boolean;
  confirmation: LiveConfirmationMode;
  announcement: string;
}

const NO_RUNS: LiveRuns = {};

function readLive(projectId: string, branch: string): Promise<LiveRead> {
  return playwrightLiveRepository
    .getPlaywrightLive(projectId, branch)
    .then((run): LiveRead => ({ kind: 'run', run }))
    .catch((cause: unknown): LiveRead =>
      errorStatus(cause) === 404 ? { kind: 'missing' } : { kind: 'error' },
    );
}

function runsFor(view: { key: string; runs: LiveRuns }, key: string): LiveRuns {
  return view.key === key ? view.runs : NO_RUNS;
}

export function usePlaywrightLiveViewModel(options: {
  repositories: ReadonlyArray<LiveRepository>;
  branch: string;
  enabled: boolean;
  startedAt: number | null;
  onFinished: () => void;
}): PlaywrightLiveViewModel {
  const { repositories, enabled, startedAt } = options;
  const key = repositories.map((repository) => repository.projectId).join(',');
  const visible = usePageVisible();
  const [view, setView] = useState<{ key: string; runs: LiveRuns }>({
    key,
    runs: NO_RUNS,
  });
  const [supported, setSupported] = useState<boolean | null>(null);
  const [announcement, setAnnouncement] = useState('');
  const [arrivedFor, setArrivedFor] = useState<number | null>(null);
  const latest = useRef({ options, view, supported, arrivedFor });

  useEffect(() => {
    latest.current = { options, view, supported, arrivedFor };
  });

  useEffect(() => {
    if (!enabled || !visible || !key || latest.current.supported === false)
      return;
    let cancelled = false;
    let timer: number | undefined;
    const pollingSince = Date.now();
    const dispatchedAt = startedAt;

    function apply(round: LiveRound): boolean {
      latest.current.view = { key, runs: round.runs };
      setView(latest.current.view);
      if (round.milestones.length > 0)
        setAnnouncement(round.milestones.join(' '));
      latest.current.supported = !round.missing;
      setSupported(!round.missing);
      return !round.missing;
    }

    function settleArrival(round: LiveRound, now: number) {
      if (
        !arrivalSettled(
          dispatchedAt,
          latest.current.arrivedFor,
          round.arrived,
          now,
        )
      )
        return;
      latest.current.arrivedFor = dispatchedAt;
      setArrivedFor(dispatchedAt);
    }

    async function tick() {
      const { options: current, view: known } = latest.current;
      const reads = await Promise.all(
        current.repositories.map((repository) =>
          readLive(repository.projectId, current.branch),
        ),
      );
      if (cancelled) return;
      const round = applyLiveReads(
        runsFor(known, key),
        current.repositories,
        reads,
      );
      if (!apply(round)) return;
      if (round.finished) current.onFinished();
      const now = Date.now();
      settleArrival(round, now);
      const keep = liveKeepPolling({
        runs: Object.values(round.runs),
        supported: true,
        awaitingUntil: awaitingDeadline(
          dispatchedAt,
          latest.current.arrivedFor,
        ),
        now,
      });
      if (keep && now - pollingSince < LIVE_POLL_MAX_MS)
        timer = window.setTimeout(() => void tick(), LIVE_POLL_INTERVAL_MS);
    }

    void tick();
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [enabled, visible, key, startedAt]);

  const runs = runsFor(view, key);
  const awaiting =
    startedAt !== null && arrivedFor !== startedAt && supported !== false;
  return {
    supported,
    runs,
    awaiting,
    confirmation: liveConfirmationMode({
      supported,
      awaiting,
      anyRun: Object.values(runs).some(Boolean),
    }),
    announcement,
  };
}

function awaitingDeadline(
  dispatchedAt: number | null,
  arrivedFor: number | null,
): number | null {
  return dispatchedAt !== null && arrivedFor !== dispatchedAt
    ? dispatchedAt + LIVE_DISPATCH_GRACE_MS
    : null;
}

function arrivalSettled(
  dispatchedAt: number | null,
  arrivedFor: number | null,
  arrived: boolean,
  now: number,
): boolean {
  const deadline = awaitingDeadline(dispatchedAt, arrivedFor);
  if (deadline === null) return false;
  return arrived || now >= deadline;
}
