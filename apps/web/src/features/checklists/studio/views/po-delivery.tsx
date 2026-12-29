'use client';

import { useNameOf, type NameOf } from '@/features/people/names';
import './po-studio.css';

import type { ReactNode } from 'react';

import { FormDialog } from '@/features/groups/workspace';

import {
  deliveredBannerTitle,
  deliveredRepositoryDetail,
  mergeAllConfirmText,
  projectMergeConfirmText,
  mergeAllErrorTitle,
  mergeAllFailures,
  mergeAllRowState,
  mergeAllSummary,
} from '../../model/iteration-rules';
import type {
  CurrentIteration,
  MergeAllError,
  MergeAllResult,
} from '../../model/iteration-types';
import type { QaPromotionIteration } from '../../model/qa-promotion-types';
import type { PoDeliveryViewModel } from '../view-models/use-po-delivery-view-model';
import { useShowRepositories } from '../view-models/repository-visibility';
import { CheckIcon, MergeIcon } from './studio-icons';

function bannerTitle(
  delivered: CurrentIteration | null,
  fallback: QaPromotionIteration | null,
  nameOf: NameOf,
): string {
  if (delivered)
    return deliveredBannerTitle(delivered.iteration, undefined, nameOf);
  if (fallback)
    return deliveredBannerTitle({ ...fallback, deliveredByLogin: null });
  return 'Delivered to production';
}

export function PoDeliveredBanner({
  current,
  fallback,
  next,
}: Readonly<{
  current: CurrentIteration | null;
  fallback: QaPromotionIteration | null;
  next?: ReactNode;
}>) {
  const delivered = current?.iteration.status === 'delivered' ? current : null;
  const showRepositories = useShowRepositories();
  const nameOf = useNameOf();
  return (
    <div className="po-delivered" role="status">
      <p className="po-delivered__title">
        <span className="po-delivered__mark" aria-hidden="true">
          <CheckIcon />
        </span>
        {bannerTitle(delivered, fallback, nameOf)}
      </p>
      <p className="po-delivered__text">
        {showRepositories
          ? "Every repository's main holds the uat heads QA signed off. Nothing here can change any more."
          : 'Main holds exactly what QA signed off. Nothing here can change any more.'}
      </p>
      {showRepositories &&
      delivered &&
      delivered.deliveredRepositories.length > 0 ? (
        <ul
          className="po-delivery__rows"
          aria-label="How each repository reached main"
        >
          {delivered.deliveredRepositories.map((repository) => (
            <li
              key={repository.projectId}
              className="po-delivery__row"
              data-tone="success"
            >
              <span className="po-delivery__name">
                {repository.repoFullName}
              </span>
              <span className="po-delivery__state po-delivery__state--detail">
                {deliveredRepositoryDetail(repository)}
              </span>
            </li>
          ))}
        </ul>
      ) : null}
      {next ? <div className="po-delivered__next">{next}</div> : null}
    </div>
  );
}

function ResultRows({ result }: Readonly<{ result: MergeAllResult }>) {
  return (
    <ul className="po-delivery__rows" aria-label="Merge results">
      {result.repositories.map((row) => {
        const state = mergeAllRowState(row);
        return (
          <li
            key={row.projectId}
            className="po-delivery__row"
            data-tone={state.tone}
          >
            <span className="po-delivery__name">{row.repoFullName}</span>
            <span className="po-delivery__state">{state.label}</span>
            {row.message && state.tone === 'danger' ? (
              <span className="po-delivery__message">{row.message}</span>
            ) : null}
          </li>
        );
      })}
    </ul>
  );
}

function FailureMessages({ result }: Readonly<{ result: MergeAllResult }>) {
  const messages = [
    ...new Set(
      mergeAllFailures(result)
        .map((row) => row.message)
        .filter((m): m is string => Boolean(m)),
    ),
  ];
  if (messages.length === 0) return null;
  return (
    <ul className="po-delivery__reasons">
      {messages.map((message) => (
        <li key={message}>{message}</li>
      ))}
    </ul>
  );
}

function ResultOutcome({
  vm,
  result,
}: Readonly<{ vm: PoDeliveryViewModel; result: MergeAllResult }>) {
  const failed = mergeAllFailures(result).length > 0;
  const showRepositories = useShowRepositories();
  return (
    <div
      className="po-delivery__outcome"
      data-tone={failed ? 'danger' : 'success'}
    >
      <p className="po-delivery__outcome-title">{mergeAllSummary(result)}</p>
      {showRepositories ? (
        <ResultRows result={result} />
      ) : (
        <FailureMessages result={result} />
      )}
      <div className="po-delivery__actions">
        {failed ? (
          <button
            type="button"
            className="primary-button po-delivery__retry"
            disabled={vm.mergeState !== 'idle'}
            onClick={() => void vm.retry()}
          >
            {vm.mergeState === 'merging' ? 'Merging…' : 'Retry the rest'}
          </button>
        ) : null}
        <button
          type="button"
          className="qa-text-button"
          onClick={vm.dismissOutcome}
        >
          Dismiss
        </button>
      </div>
    </div>
  );
}

function ErrorOutcome({
  vm,
  error,
}: Readonly<{ vm: PoDeliveryViewModel; error: MergeAllError }>) {
  return (
    <div className="po-delivery__outcome" data-tone="danger">
      <p className="po-delivery__outcome-title">
        {mergeAllErrorTitle(error.kind)}
      </p>
      <p className="po-delivery__outcome-text">{error.message}</p>
      {error.reasons.length > 0 ? (
        <ul className="po-delivery__reasons">
          {error.reasons.map((reason) => (
            <li key={reason}>{reason}</li>
          ))}
        </ul>
      ) : null}
      <div className="po-delivery__actions">
        {error.signIn ? (
          <a className="ghost-button" href={vm.signInHref}>
            Sign in again
          </a>
        ) : null}
        <button
          type="button"
          className="qa-text-button"
          onClick={vm.dismissOutcome}
        >
          Dismiss
        </button>
      </div>
    </div>
  );
}

export function MergeAllOutcome({ vm }: Readonly<{ vm: PoDeliveryViewModel }>) {
  const outcome = vm.outcome;
  if (outcome?.kind === 'result')
    return <ResultOutcome vm={vm} result={outcome.result} />;
  if (outcome?.kind === 'error')
    return <ErrorOutcome vm={vm} error={outcome.error} />;
  return null;
}

export function MergeAllToMain({ vm }: Readonly<{ vm: PoDeliveryViewModel }>) {
  if (!vm.canMergeAll) return null;
  return (
    <button
      type="button"
      className="primary-button qa-promo__merge"
      disabled={vm.mergeState !== 'idle'}
      onClick={vm.openConfirm}
    >
      <MergeIcon />
      {vm.mergeState === 'merging' ? 'Merging…' : 'Merge to main'}
    </button>
  );
}

export function MergeAllDialog({
  vm,
  projectName,
}: Readonly<{ vm: PoDeliveryViewModel; projectName: string }>) {
  const showRepositories = useShowRepositories();
  if (!vm.canMergeAll) return null;
  return (
    <FormDialog
      open={vm.dialogOpen}
      onClose={vm.cancelConfirm}
      portal
      title={
        showRepositories
          ? 'Merge every repository into main?'
          : `Merge ${projectName} into main?`
      }
      description={
        showRepositories
          ? mergeAllConfirmText(projectName, vm.pending)
          : projectMergeConfirmText(projectName)
      }
      submitLabel="Merge to main"
      submitting={vm.mergeState === 'merging'}
      error={vm.dialogError}
      onSubmit={() => void vm.confirmMergeAll()}
    >
      {showRepositories ? (
        <ul className="po-delivery__rows" aria-label="Repositories to merge">
          {vm.pending.map((repository) => (
            <li
              key={repository.projectId}
              className="po-delivery__row"
              data-tone="neutral"
            >
              <span className="po-delivery__name">
                {repository.repoFullName}
              </span>
              <span className="po-delivery__state">uat → main</span>
            </li>
          ))}
        </ul>
      ) : null}
    </FormDialog>
  );
}
