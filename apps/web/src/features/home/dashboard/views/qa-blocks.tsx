'use client';

import Link from 'next/link';
import type { ReactNode } from 'react';

import {
  defectParts,
  partsTotal,
  runStatusBadge,
  shortTime,
  testsLabel,
  verificationParts,
  verifyStatusLabel,
  verifyTone,
} from '../../model/home-label-rules';
import { homeBlockState } from '../../model/home-layout-rules';
import type {
  RetestRow,
  UatAutomationRow,
  VerificationRow,
} from '../../model/home-persona-types';
import { shortRepoName } from '../../model/home-rules';
import {
  BarLegend,
  EmptyLine,
  HomeBlock,
  HomeLine,
  StageBar,
  ToneIcon,
} from './home-card';
import { Paged } from './home-paging';
import { HomeRow, HomeRowList, type BlockContext } from './persona-blocks';

export const QA_COUNTS_MISSING = 'QA counts did not load.';

const NO_VERIFICATION = { passed: 0, failed: 0, blocked: 0, pending: 0 };
const VERIFICATION_LEGEND = verificationParts(NO_VERIFICATION);

function VerificationLink({ row }: Readonly<{ row: VerificationRow }>) {
  const badge = runStatusBadge(row.status, row.verdict);
  return (
    <Link href={row.href} className="home-verify">
      <strong>{row.name}</strong>
      <StageBar parts={verificationParts(row.counts)} empty="Not started" />
      {row.status === 'open' ? null : <ToneIcon {...badge} />}
    </Link>
  );
}

export function verificationBlock(ctx: BlockContext): ReactNode {
  const { data, reduced } = ctx;
  return (
    <HomeBlock
      id="projects-in-verification"
      title="Verification"
      legend={
        data.verification.length ? (
          <BarLegend parts={VERIFICATION_LEGEND} />
        ) : null
      }
      note={data.fallbackLine}
      state={homeBlockState('projects-in-verification', ctx.states)}
      reduced={reduced}
      order={ctx.order}
    >
      {data.verification.length ? (
        <Paged
          items={data.verification}
          rows="third"
          label="Verification pages"
        >
          {(shown) => (
            <HomeRowList label="Projects in QA testing" reduced={reduced}>
              {shown.map((row) => (
                <HomeRow key={row.deliveryProjectId} reduced={reduced}>
                  <VerificationLink row={row} />
                </HomeRow>
              ))}
            </HomeRowList>
          )}
        </Paged>
      ) : (
        <EmptyLine>Nothing in QA yet.</EmptyLine>
      )}
    </HomeBlock>
  );
}

function UatLink({ row }: Readonly<{ row: UatAutomationRow }>) {
  const status = verifyStatusLabel(row.verify);
  return (
    <HomeLine
      href={row.href}
      icon={<ToneIcon tone={verifyTone(row.verify)} label={status} />}
      title={shortRepoName(row.repoFullName)}
      detail={row.tests ? `${row.tests.passed}/${row.tests.total}` : null}
      tip={testsLabel(row.tests) ?? status}
      end={shortTime(row.startedAt)}
    />
  );
}

export function uatAutomationBlock(ctx: BlockContext): ReactNode {
  const { data, reduced } = ctx;
  return (
    <HomeBlock
      id="uat-automation"
      title="UAT runs"
      state={homeBlockState('uat-automation', ctx.states)}
      reduced={reduced}
      order={ctx.order}
    >
      {data.uatAutomation.length ? (
        <Paged items={data.uatAutomation} rows="third" label="UAT run pages">
          {(shown) => (
            <HomeRowList
              label="Latest uat run per repository"
              reduced={reduced}
            >
              {shown.map((row) => (
                <HomeRow key={row.repoFullName} reduced={reduced}>
                  <UatLink row={row} />
                </HomeRow>
              ))}
            </HomeRowList>
          )}
        </Paged>
      ) : (
        <EmptyLine>No uat runs yet.</EmptyLine>
      )}
    </HomeBlock>
  );
}

function RetestList({
  rows,
  reduced,
}: Readonly<{ rows: ReadonlyArray<RetestRow>; reduced: boolean | null }>) {
  if (!rows.length) return <EmptyLine>All clear.</EmptyLine>;
  return (
    <Paged items={rows} rows="few" label="Re-test pages">
      {(shown) => (
        <HomeRowList
          label="Projects with items ready for a re-test"
          reduced={reduced}
        >
          {shown.map((row) => (
            <HomeRow key={row.deliveryProjectId} reduced={reduced}>
              <HomeLine href={row.href} title={row.name} end={row.ready} />
            </HomeRow>
          ))}
        </HomeRowList>
      )}
    </Paged>
  );
}

export function retestBlock(ctx: BlockContext): ReactNode {
  const rows = ctx.data.retest;
  return (
    <HomeBlock
      id="ready-for-retest"
      title="Re-test"
      state={homeBlockState('ready-for-retest', ctx.states)}
      reduced={ctx.reduced}
      order={ctx.order}
    >
      {rows ? (
        <RetestList rows={rows} reduced={ctx.reduced} />
      ) : (
        <EmptyLine>{QA_COUNTS_MISSING}</EmptyLine>
      )}
    </HomeBlock>
  );
}

export function defectsBlock(ctx: BlockContext): ReactNode {
  const parts = defectParts(ctx.data.defects);
  return (
    <HomeBlock
      id="defects"
      title="Defects"
      state={homeBlockState('defects', ctx.states)}
      reduced={ctx.reduced}
      order={ctx.order}
    >
      {partsTotal(parts) ? (
        <>
          <BarLegend parts={parts} />
          <StageBar parts={parts} empty="" />
        </>
      ) : (
        <EmptyLine>All clear.</EmptyLine>
      )}
    </HomeBlock>
  );
}
