'use client';

import { motion } from 'framer-motion';
import type { ReactNode } from 'react';

import { shortTime } from '../../model/home-label-rules';
import { homeBlockState } from '../../model/home-layout-rules';
import { runHealthLine } from '../../model/home-overview-rules';
import type { HomeBlockState } from '../../model/home-persona-types';
import { shortRepoName, timeAgo } from '../../model/home-rules';
import { runCardHref, runCardReason } from '../../model/home-run-card-rules';
import { runTone } from '../../model/home-run-rules';
import type { RunGroup, RunStats } from '../../model/home-types';
import { EmptyLine, HomeBlock, HomeLine, InlineLink } from './home-card';
import { Paged } from './home-paging';
import { EASE_OUT } from './motion';
import { RunIcon, type BlockContext } from './persona-blocks';

function RunSparkline({
  stats,
  reduced,
}: Readonly<{ stats: RunStats; reduced: boolean | null }>) {
  const bars = stats.outcomes.slice(0, 14).reverse();
  return (
    <div
      className="ops-spark"
      role="img"
      aria-label={runHealthLine(stats)}
      title={runHealthLine(stats)}
    >
      {bars.map((outcome, index) => (
        <motion.span
          key={index}
          className={`ops-spark-bar ops-spark-bar--${outcome}`}
          initial={reduced ? false : { opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{
            delay: reduced ? 0 : index * 0.028,
            duration: 0.32,
            ease: EASE_OUT,
          }}
        />
      ))}
    </div>
  );
}

function runTip(run: RunGroup): string {
  return [run.branch, timeAgo(run.startedAt), runCardReason(run)]
    .filter(Boolean)
    .join(' · ');
}

export function RunsBlock({
  id,
  title,
  stats,
  rows = 'many',
  runs,
  emptyText,
  state,
  reduced,
  order,
  projectIds,
}: Readonly<{
  id: string;
  title: string;
  stats: RunStats;
  rows?: 'third' | 'many';
  runs: ReadonlyArray<RunGroup>;
  emptyText: string;
  state: HomeBlockState;
  reduced: boolean | null;
  order: number;
  projectIds: ReadonlyMap<string, string>;
}>) {
  return (
    <HomeBlock
      id={id}
      title={title}
      action={
        runs.length ? (
          <InlineLink href="/runs" label="All runs">
            All
          </InlineLink>
        ) : null
      }
      state={state}
      reduced={reduced}
      order={order}
    >
      {runs.length ? (
        <>
          <RunSparkline stats={stats} reduced={reduced} />
          <Paged items={runs} rows={rows} label={`${title} pages`}>
            {(shown) => (
              <ul className="home-row-list">
                {shown.map((run) => (
                  <li key={run.runId}>
                    <HomeLine
                      href={runCardHref(run, projectIds)}
                      icon={<RunIcon tone={runTone(run)} />}
                      title={shortRepoName(run.repoFullName)}
                      detail={run.branch}
                      tip={runTip(run)}
                      end={shortTime(run.startedAt)}
                    />
                  </li>
                ))}
              </ul>
            )}
          </Paged>
        </>
      ) : (
        <EmptyLine>{emptyText}</EmptyLine>
      )}
    </HomeBlock>
  );
}

export function latestRunsBlock(ctx: BlockContext): ReactNode {
  return (
    <RunsBlock
      id="latest-runs"
      title="Latest runs"
      stats={ctx.data.runStats}
      runs={ctx.data.runs}
      emptyText="No runs yet."
      state={homeBlockState('latest-runs', ctx.states)}
      reduced={ctx.reduced}
      order={ctx.order}
      projectIds={ctx.data.runProjectIds}
    />
  );
}
