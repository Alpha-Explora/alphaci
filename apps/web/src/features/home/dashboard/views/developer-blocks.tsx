'use client';

import Link from 'next/link';
import type { ReactNode } from 'react';

import { defectParts, partsSummary } from '../../model/home-label-rules';
import { homeBlockState } from '../../model/home-layout-rules';
import { MY_WORK_EMPTY_LINE } from '../../model/home-persona-rules';
import type {
  MyWorkProject,
  MyWorkRepository,
  ReturnedRow,
} from '../../model/home-persona-types';
import {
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
  RunIcon,
  type BlockContext,
} from './persona-blocks';
import { RunsBlock } from './pipeline-runs';

const REPOSITORIES_SHOWN = 2;

function ReturnedLink({ row }: Readonly<{ row: ReturnedRow }>) {
  return (
    <HomeLine
      href={row.href}
      icon={<ToneIcon tone="danger" label="Returned by QA" />}
      title={row.name}
      tip={partsSummary(defectParts(row.defects)) || undefined}
      end={row.returned}
    />
  );
}

export function returnedByQaBlock(ctx: BlockContext): ReactNode {
  const { data, reduced } = ctx;
  return (
    <HomeBlock
      id="returned-by-qa"
      title="Returned by QA"
      state={homeBlockState('returned-by-qa', ctx.states)}
      reduced={reduced}
      order={ctx.order}
    >
      {data.returned.length ? (
        <Paged items={data.returned} rows="third" label="Returned pages">
          {(shown) => (
            <HomeRowList
              label="Projects with items returned by QA"
              reduced={reduced}
            >
              {shown.map((row) => (
                <HomeRow key={row.deliveryProjectId} reduced={reduced}>
                  <ReturnedLink row={row} />
                </HomeRow>
              ))}
            </HomeRowList>
          )}
        </Paged>
      ) : (
        <EmptyLine>All clear.</EmptyLine>
      )}
    </HomeBlock>
  );
}

export function scopedRunsBlock(ctx: BlockContext): ReactNode {
  const mine = ctx.data.scope.mode === 'mine';
  return (
    <RunsBlock
      id="scoped-runs"
      title={mine ? 'My runs' : 'Team runs'}
      stats={ctx.data.runStats}
      rows="third"
      runs={ctx.data.runs}
      emptyText="No runs yet."
      state={homeBlockState('scoped-runs', ctx.states)}
      reduced={ctx.reduced}
      order={ctx.order}
      projectIds={ctx.data.runProjectIds}
    />
  );
}

function RepositoryLine({
  repository,
}: Readonly<{ repository: MyWorkRepository }>) {
  const content = (
    <>
      <RunIcon tone={repository.tone} />
      <span className="home-work-repo-name">{repository.name}</span>
      {repository.branch ? (
        <span className="home-work-branch">{repository.branch}</span>
      ) : null}
    </>
  );
  if (!repository.href)
    return <span className="home-work-repo">{content}</span>;
  return (
    <Link
      href={repository.href}
      className="home-work-repo home-work-repo--link"
    >
      {content}
    </Link>
  );
}

function WorkProject({ project }: Readonly<{ project: MyWorkProject }>) {
  const hidden = project.repositories.length - REPOSITORIES_SHOWN;
  return (
    <li className="home-work-project">
      <Link href={project.href} className="home-work-project-link">
        <strong>{project.name}</strong>
        <span className="dashboard-row-arrow" aria-hidden="true">
          →
        </span>
      </Link>
      {project.waiting ? (
        <p className="home-work-waiting" role="status" title={project.waiting}>
          Waiting for the next version
        </p>
      ) : null}
      {project.repositories.length ? (
        <ul
          className="home-work-repos"
          aria-label={`Repositories in ${project.name}`}
        >
          {project.repositories
            .slice(0, REPOSITORIES_SHOWN)
            .map((repository) => (
              <li key={repository.repositoryId}>
                <RepositoryLine repository={repository} />
              </li>
            ))}
          {hidden > 0 ? <li className="home-work-empty">+{hidden}</li> : null}
        </ul>
      ) : (
        <p className="home-work-empty">No repositories yet.</p>
      )}
    </li>
  );
}

export function myWorkBlock(ctx: BlockContext): ReactNode {
  const { data } = ctx;
  const href = data.addRepositoryHref;
  return (
    <HomeBlock
      id="my-work"
      title={data.scope.mode === 'mine' ? 'My work' : 'Team Projects'}
      action={
        href ? (
          <InlineLink href={href} label="Add repository">
            Add
          </InlineLink>
        ) : null
      }
      note={data.fallbackLine}
      state={homeBlockState('my-work', ctx.states)}
      reduced={ctx.reduced}
      order={ctx.order}
    >
      {data.myWork.length ? (
        <Paged items={data.myWork} rows="third" label="Project pages">
          {(shown) => (
            <ul className="home-work-list">
              {shown.map((project) => (
                <WorkProject
                  key={project.deliveryProjectId}
                  project={project}
                />
              ))}
            </ul>
          )}
        </Paged>
      ) : (
        <EmptyLine>{MY_WORK_EMPTY_LINE}</EmptyLine>
      )}
    </HomeBlock>
  );
}
