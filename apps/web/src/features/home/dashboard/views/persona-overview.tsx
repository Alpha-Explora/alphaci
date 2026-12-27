'use client';

import { motion } from 'framer-motion';
import { Fragment, type ReactNode } from 'react';

import {
  homeBlockState,
  homeMetricsLoading,
} from '../../model/home-layout-rules';
import {
  homeEmptyStateFor,
  isPersonaHomeEmpty,
  WAITING_FOR_FIRST_PROJECT,
} from '../../model/home-persona-rules';
import type {
  HomeBlockId,
  HomeLayout,
  HomeSectionStates,
  PersonaDashboard,
} from '../../model/home-persona-types';
import type { ProvisionedProject, RunGroup } from '../../model/home-types';
import {
  myWorkBlock,
  returnedByQaBlock,
  scopedRunsBlock,
} from './developer-blocks';
import { GetStartedJourney } from './get-started-journey';
import { sectionVariants } from './motion';
import {
  boardBlock,
  BranchHealthBlock,
  PersonaMetricsRail,
  type BlockContext,
} from './persona-blocks';
import { nextStepsBlock, projectStatusBlock } from './product-owner-blocks';
import {
  defectsBlock,
  retestBlock,
  uatAutomationBlock,
  verificationBlock,
} from './qa-blocks';
import { latestRunsBlock } from './pipeline-runs';

const BLOCKS: Readonly<Record<HomeBlockId, (ctx: BlockContext) => ReactNode>> =
  {
    'returned-by-qa': returnedByQaBlock,
    'scoped-runs': scopedRunsBlock,
    'my-work': myWorkBlock,
    'projects-in-verification': verificationBlock,
    'uat-automation': uatAutomationBlock,
    'ready-for-retest': retestBlock,
    defects: defectsBlock,
    'branch-health': (ctx) => (
      <BranchHealthBlock
        data={ctx.data}
        state={homeBlockState('branch-health', ctx.states)}
        reduced={ctx.reduced}
        order={ctx.order}
      />
    ),
    board: boardBlock,
    'next-steps': nextStepsBlock,
    'project-status': projectStatusBlock,
    'latest-runs': latestRunsBlock,
  };

function WaitingForFirstProject({
  reduced,
}: Readonly<{ reduced: boolean | null }>) {
  return (
    <motion.section
      className="home-waiting"
      aria-labelledby="home-waiting-title"
      custom={2}
      variants={sectionVariants}
      initial={reduced ? false : 'hidden'}
      animate="visible"
    >
      <span
        className={`home-waiting-pulse${reduced ? ' home-waiting-pulse--still' : ''}`}
        aria-hidden="true"
      />
      <div className="home-waiting-copy">
        <p className="dashboard-section-kicker">NO PROJECTS YET</p>
        <h2 id="home-waiting-title">{WAITING_FOR_FIRST_PROJECT}</h2>
        <p>
          Once it exists, its repositories, runs and QA progress show up here.
        </p>
      </div>
    </motion.section>
  );
}

function EmptyHome({
  layout,
  projects,
  runs,
  historyCount,
  reduced,
}: Readonly<{
  layout: HomeLayout;
  projects: ProvisionedProject[];
  runs: RunGroup[];
  historyCount: number;
  reduced: boolean | null;
}>) {
  return (
    <div className="dashboard-flow dashboard-flow--empty">
      {homeEmptyStateFor(layout.persona) === 'journey' ? (
        <GetStartedJourney
          projects={projects}
          runs={runs}
          historyCount={historyCount}
          reduced={reduced}
        />
      ) : (
        <WaitingForFirstProject reduced={reduced} />
      )}
    </div>
  );
}

export function PersonaOverview({
  layout,
  data,
  states,
  projects,
  runs,
  historyCount,
  reduced,
  reviews,
}: Readonly<{
  reviews?: ReactNode;
  layout: HomeLayout;
  data: PersonaDashboard;
  states: HomeSectionStates;
  projects: ProvisionedProject[];
  runs: RunGroup[];
  historyCount: number;
  reduced: boolean | null;
}>) {
  const empty = isPersonaHomeEmpty({
    states,
    projectCount: projects.length,
    teamProjectCount: data.scope.projectIds.length,
  });
  if (empty) {
    return (
      <EmptyHome
        layout={layout}
        projects={projects}
        runs={runs}
        historyCount={historyCount}
        reduced={reduced}
      />
    );
  }

  const base = { data, states, reduced };
  return (
    <div className="dashboard-flow">
      <PersonaMetricsRail
        metrics={data.metrics}
        loading={homeMetricsLoading(states)}
        reduced={reduced}
      />
      <div className="dashboard-main-grid">
        <div className="home-main-col">
          {reviews}
          {layout.main.map((id, index) => (
            <Fragment key={id}>
              {BLOCKS[id]({ ...base, order: 2 + index })}
            </Fragment>
          ))}
        </div>
        <aside className="dashboard-side-col" aria-label="Summary">
          {layout.side.map((id, index) => (
            <Fragment key={id}>
              {BLOCKS[id]({ ...base, order: 3 + index })}
            </Fragment>
          ))}
        </aside>
      </div>
    </div>
  );
}
