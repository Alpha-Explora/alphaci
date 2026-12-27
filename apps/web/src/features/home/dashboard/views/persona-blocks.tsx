'use client';

import Link from 'next/link';
import { motion } from 'framer-motion';
import type { ReactNode } from 'react';

import { homeBlockState } from '../../model/home-layout-rules';
import {
  BOARD_LEGEND,
  boardParts,
  branchStatusRows,
} from '../../model/home-overview-rules';
import { HEALTH_BRANCHES } from '../../model/home-run-rules';
import type {
  HomeBlockState,
  HomeMetric,
  HomeSectionStates,
  HomeStage,
  PersonaDashboard,
  ProjectStatusRow,
  RepoRunTone,
} from '../../model/home-persona-types';
import {
  BarLegend,
  DashboardMetric,
  EmptyLine,
  HomeBlock,
  StageBar,
  ToneIcon,
} from './home-card';
import { Paged } from './home-paging';
import { EASE_OUT, sectionVariants } from './motion';

export interface BlockContext {
  data: PersonaDashboard;
  states: HomeSectionStates;
  reduced: boolean | null;
  order: number;
}

const listVariants = {
  hidden: {},
  visible: { transition: { staggerChildren: 0.05, delayChildren: 0.04 } },
};

const rowVariants = {
  hidden: { opacity: 0, y: 8 },
  visible: { opacity: 1, y: 0, transition: { duration: 0.3, ease: EASE_OUT } },
};

export function HomeRowList({
  label,
  reduced,
  children,
}: Readonly<{ label: string; reduced: boolean | null; children: ReactNode }>) {
  return (
    <motion.ul
      className="home-row-list"
      aria-label={label}
      variants={reduced ? undefined : listVariants}
      initial={reduced ? false : 'hidden'}
      animate="visible"
    >
      {children}
    </motion.ul>
  );
}

export function HomeRow({
  reduced,
  children,
}: Readonly<{ reduced: boolean | null; children: ReactNode }>) {
  return (
    <motion.li variants={reduced ? undefined : rowVariants}>
      {children}
    </motion.li>
  );
}

export function PersonaMetricsRail({
  metrics,
  loading,
  reduced,
}: Readonly<{
  metrics: ReadonlyArray<HomeMetric>;
  loading: boolean;
  reduced: boolean | null;
}>) {
  return (
    <motion.section
      className="metrics-rail"
      aria-label="Workspace metrics"
      custom={1}
      variants={sectionVariants}
      initial={reduced ? false : 'hidden'}
      animate="visible"
    >
      {metrics.map((metric) => (
        <DashboardMetric
          key={metric.id}
          value={metric.value}
          label={metric.label}
          loading={loading}
          reduced={reduced}
          href={metric.href ?? undefined}
          suffix={metric.suffix}
          hint={metric.hint}
        />
      ))}
    </motion.section>
  );
}

const RUN_STATUS: Readonly<Record<RepoRunTone, HomeStage>> = {
  success: { label: 'Passed', tone: 'ok' },
  failure: { label: 'Failed', tone: 'danger' },
  running: { label: 'Running', tone: 'running' },
  warning: { label: 'Incomplete', tone: 'warn' },
  none: { label: 'No run', tone: 'muted' },
};

export function RunIcon({ tone }: Readonly<{ tone: RepoRunTone }>) {
  return <ToneIcon {...RUN_STATUS[tone]} />;
}

function BoardCell({ row }: Readonly<{ row: ProjectStatusRow }>) {
  if (!row.board || !row.boardHref) return null;
  return (
    <Link href={row.boardHref}>
      <span className="sr-only">Board of {row.name}: </span>
      <StageBar parts={boardParts(row.board)} empty="No stories" />
    </Link>
  );
}

function StatusRow({
  row,
  board,
  branches,
}: Readonly<{ row: ProjectStatusRow; board: boolean; branches: boolean }>) {
  return (
    <tr title={row.detail || undefined}>
      <th scope="row">
        {row.href ? <Link href={row.href}>{row.name}</Link> : row.name}
      </th>
      {board ? (
        <td>
          <BoardCell row={row} />
        </td>
      ) : null}
      {branches
        ? HEALTH_BRANCHES.map((branch) => (
            <td key={branch} className="home-table-branch">
              <RunIcon tone={row.cells?.[branch] ?? 'none'} />
            </td>
          ))
        : null}
    </tr>
  );
}

export function StatusTable({
  rows,
  first,
  board = false,
  branches = false,
}: Readonly<{
  rows: ReadonlyArray<ProjectStatusRow>;
  first: string;
  board?: boolean;
  branches?: boolean;
}>) {
  return (
    <table className="home-table">
      <colgroup>
        <col className="home-col-name" />
      </colgroup>
      <thead className={branches ? undefined : 'sr-only'}>
        <tr>
          <th scope="col">
            <span className="sr-only">{first}</span>
          </th>
          {board ? (
            <th scope="col" className="home-table-board">
              <span className="sr-only">Board</span>
            </th>
          ) : null}
          {branches
            ? HEALTH_BRANCHES.map((branch) => (
                <th scope="col" key={branch} className="home-table-branch">
                  {branch}
                </th>
              ))
            : null}
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => (
          <StatusRow
            key={row.key}
            row={row}
            board={board}
            branches={branches}
          />
        ))}
      </tbody>
    </table>
  );
}

export function boardBlock(ctx: BlockContext): ReactNode {
  const rows = ctx.data.projectStatus.filter((row) => row.board !== null);
  return (
    <HomeBlock
      id="board"
      title="Board"
      legend={rows.length ? <BarLegend parts={BOARD_LEGEND} /> : null}
      state={homeBlockState('board', ctx.states)}
      reduced={ctx.reduced}
      order={ctx.order}
    >
      {rows.length ? (
        <Paged items={rows} rows="third" label="Board pages">
          {(shown) => <StatusTable rows={shown} first="Project" board />}
        </Paged>
      ) : (
        <EmptyLine>No Projects yet.</EmptyLine>
      )}
    </HomeBlock>
  );
}

export function BranchHealthBlock({
  data,
  state,
  reduced,
  order,
}: Readonly<{
  data: PersonaDashboard;
  state: HomeBlockState;
  reduced: boolean | null;
  order: number;
}>) {
  const rows = branchStatusRows(data.branchHealth);
  return (
    <HomeBlock
      id="branch-health"
      title="Branches"
      state={state}
      reduced={reduced}
      order={order}
    >
      {rows.length ? (
        <Paged items={rows} rows="few" label="Repository pages">
          {(shown) => <StatusTable rows={shown} first="Repository" branches />}
        </Paged>
      ) : (
        <EmptyLine>No repositories yet.</EmptyLine>
      )}
    </HomeBlock>
  );
}
