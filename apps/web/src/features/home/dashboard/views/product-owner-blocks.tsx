'use client';

import type { ReactNode } from 'react';

import { homeBlockState } from '../../model/home-layout-rules';
import { BOARD_LEGEND } from '../../model/home-overview-rules';
import type { HomeStage, NextStep } from '../../model/home-persona-types';
import {
  BarLegend,
  EmptyLine,
  HomeBlock,
  HomeLine,
  InlineLink,
  ToneIcon,
} from './home-card';
import { Paged } from './home-paging';
import {
  HomeRow,
  HomeRowList,
  StatusTable,
  type BlockContext,
} from './persona-blocks';

const STEP_KINDS: Readonly<Record<NextStep['kind'], HomeStage>> = {
  failing: { label: 'Failing', tone: 'danger' },
  health: { label: 'Needs repair', tone: 'danger' },
  ship: { label: 'Ready to ship', tone: 'ok' },
  setup: { label: 'Setup', tone: 'warn' },
};

function StepsBody({ ctx }: Readonly<{ ctx: BlockContext }>) {
  const steps = ctx.data.nextSteps;
  if (steps.length)
    return (
      <Paged items={steps} rows="few" label="Attention pages">
        {(shown) => (
          <HomeRowList label="What needs your attention" reduced={ctx.reduced}>
            {shown.map((step) => (
              <HomeRow key={step.key} reduced={ctx.reduced}>
                <HomeLine
                  href={step.href}
                  icon={<ToneIcon {...STEP_KINDS[step.kind]} />}
                  title={step.title}
                  detail={step.summary}
                  tip={`${step.action}. ${step.detail}`}
                  end="→"
                />
              </HomeRow>
            ))}
          </HomeRowList>
        )}
      </Paged>
    );
  if (ctx.states.qaOverview.error) return null;
  return <EmptyLine>All clear.</EmptyLine>;
}

export function nextStepsBlock(ctx: BlockContext): ReactNode {
  return (
    <HomeBlock
      id="next-steps"
      title="Needs attention"
      note={ctx.states.qaOverview.error}
      state={homeBlockState('next-steps', ctx.states)}
      reduced={ctx.reduced}
      order={ctx.order}
    >
      <StepsBody ctx={ctx} />
    </HomeBlock>
  );
}

export function projectStatusBlock(ctx: BlockContext): ReactNode {
  const { projectStatus, createProjectHref } = ctx.data;
  const board = projectStatus.some((row) => row.board !== null);
  return (
    <HomeBlock
      id="project-status"
      title="Projects"
      legend={board ? <BarLegend parts={BOARD_LEGEND} /> : null}
      action={
        createProjectHref ? (
          <InlineLink href={createProjectHref} label="Create project">
            New
          </InlineLink>
        ) : null
      }
      state={homeBlockState('project-status', ctx.states)}
      reduced={ctx.reduced}
      order={ctx.order}
    >
      {projectStatus.length ? (
        <Paged items={projectStatus} rows="many" label="Project pages">
          {(shown) => (
            <StatusTable rows={shown} first="Project" board={board} branches />
          )}
        </Paged>
      ) : (
        <EmptyLine>No Projects yet.</EmptyLine>
      )}
    </HomeBlock>
  );
}
