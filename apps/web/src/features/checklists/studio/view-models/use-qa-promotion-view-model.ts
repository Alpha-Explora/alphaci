'use client';

import { useEffect, useState } from 'react';
import { useCapabilities } from '@/features/capabilities/current';

import type { AppRole } from '@/shared/api/contracts';

import { qaPromotionRepository } from '../../data/qa-promotion-repository';
import { qaSignInHref } from '../../model/qa-automation-rules';
import {
  overrideOffered,
  canOfferMerge,
  mergeDisabledReason,
  mergeErrorClosesDialog,
  mergeErrorRefreshesStatus,
  normalizePromotionMerge,
  normalizePromotionStatus,
  overrideErrorMessage,
  overrideReasonProblem,
  promotionMergeError,
} from '../../model/qa-promotion-rules';
import type {
  QaPromotionMergeError,
  QaPromotionMergeResult,
  QaPromotionStatus,
} from '../../model/qa-promotion-types';
import { errorStatus } from '../../model/wire-readers';
import { useLatestRequestSequence } from '@shared/async/latest-request-sequence';

export type QaPromotionLoadStatus =
  'loading' | 'ready' | 'error' | 'unavailable';

export type QaPromotionMergeState = 'idle' | 'confirming' | 'merging';

export type QaPromotionOutcome =
  | { kind: 'merged'; result: QaPromotionMergeResult; headSha: string | null }
  | { kind: 'refused'; result: QaPromotionMergeResult }
  | { kind: 'error'; error: QaPromotionMergeError };

export interface QaPromotionViewModel {
  status: QaPromotionLoadStatus;
  data: QaPromotionStatus | null;
  error: string | null;
  refreshing: boolean;
  canMerge: boolean;
  disabledReason: string | null;
  mergeState: QaPromotionMergeState;
  dialogError: string | null;
  outcome: QaPromotionOutcome | null;
  signInHref: string;
  openConfirm: () => void;
  cancelConfirm: () => void;
  confirmMerge: () => Promise<void>;
  dismissOutcome: () => void;
  reload: () => void;
  canOverride: boolean;
  overrideState: QaPromotionMergeState;
  overrideReason: string;
  setOverrideReason: (reason: string) => void;
  overrideError: string | null;
  openOverride: () => void;
  cancelOverride: () => void;
  confirmOverride: () => Promise<void>;
}

interface LoadResult {
  key: string;
  nonce: number;
  data: QaPromotionStatus | null;
  error: string | null;
  unavailable: boolean;
}

const LOAD_ERROR =
  'Production readiness could not be loaded. Try again in a moment.';

function loadStatus(result: LoadResult | null): QaPromotionLoadStatus {
  if (!result) return 'loading';
  if (result.unavailable) return 'unavailable';
  return result.data ? 'ready' : 'error';
}

function failedLoad(
  key: string,
  nonce: number,
  cause: unknown,
  previous: LoadResult | null,
): LoadResult {
  if (errorStatus(cause) === 404)
    return { key, nonce, data: null, error: null, unavailable: true };
  const kept = previous?.key === key ? previous.data : null;
  return {
    key,
    nonce,
    data: kept,
    error: kept ? null : LOAD_ERROR,
    unavailable: false,
  };
}

function mergedHead(outcome: QaPromotionOutcome | null): string | null {
  return outcome?.kind === 'merged' ? outcome.headSha : null;
}

function mergeOffer(
  data: QaPromotionStatus | null,
  appRole: AppRole | null | undefined,
  outcome: QaPromotionOutcome | null,
): { offer: boolean; disabledReason: string | null } {
  if (!data) return { offer: false, disabledReason: null };
  return {
    offer: canOfferMerge(data, appRole),
    disabledReason: mergeDisabledReason(data, mergedHead(outcome)),
  };
}

function useWatchedReload(watch: string | null, reload: () => void) {
  const [seen, setSeen] = useState(watch);
  if (watch !== seen) {
    setSeen(watch);
    if (seen !== null && watch !== null) reload();
  }
}

export function useQaPromotionViewModel(options: {
  projectId: string;
  enabled: boolean;
  appRole: AppRole | null | undefined;
  watch: string | null;
}): QaPromotionViewModel {
  const { projectId, enabled, appRole, watch } = options;
  const [nonce, setNonce] = useState(0);
  const [result, setResult] = useState<LoadResult | null>(null);
  const [mergeState, setMergeState] = useState<QaPromotionMergeState>('idle');
  const [dialogError, setDialogError] = useState<string | null>(null);
  const [outcome, setOutcome] = useState<QaPromotionOutcome | null>(null);
  const [overrideState, setOverrideState] =
    useState<QaPromotionMergeState>('idle');
  const [overrideReason, setOverrideReason] = useState('');
  const [overrideError, setOverrideError] = useState<string | null>(null);
  const requests = useLatestRequestSequence();
  const key = projectId;
  const reload = () => setNonce((value) => value + 1);
  useWatchedReload(watch, reload);

  useEffect(() => {
    if (!enabled || !projectId) return;
    const lease = requests.begin();
    qaPromotionRepository
      .promotion(projectId)
      .then((wire) => {
        if (!lease.isCurrent()) return;
        setResult({
          key,
          nonce,
          data: normalizePromotionStatus(wire),
          error: null,
          unavailable: false,
        });
      })
      .catch((cause: unknown) => {
        if (!lease.isCurrent()) return;
        setResult((previous) => failedLoad(key, nonce, cause, previous));
      });
  }, [enabled, projectId, key, nonce, requests]);

  const current = result?.key === key ? result : null;
  const data = current?.data ?? null;
  const { releaseGovernanceEnabled } = useCapabilities();
  const { offer, disabledReason } = mergeOffer(
    data,
    releaseGovernanceEnabled ? appRole : null,
    outcome,
  );
  const overrideOffer = overrideOffered(data, releaseGovernanceEnabled);

  function openConfirm() {
    if (!offer || disabledReason || mergeState !== 'idle') return;
    setDialogError(null);
    setMergeState('confirming');
  }

  function settle(next: QaPromotionOutcome, refresh: boolean) {
    setOutcome(next);
    setMergeState('idle');
    if (refresh) reload();
  }

  async function confirmOverride() {
    if (!overrideOffer || overrideState !== 'confirming') return;
    const problem = overrideReasonProblem(overrideReason);
    if (problem) {
      setOverrideError(problem);
      return;
    }
    const headSha = data?.headSha ?? null;
    setOverrideState('merging');
    setOverrideError(null);
    try {
      const merged = normalizePromotionMerge(
        await qaPromotionRepository.mergePromotion(
          projectId,
          overrideReason.trim(),
        ),
      );
      setOverrideState('idle');
      setOverrideReason('');
      settle(
        merged.merged
          ? { kind: 'merged', result: merged, headSha }
          : { kind: 'refused', result: merged },
        true,
      );
    } catch (cause) {
      setOverrideError(overrideErrorMessage(cause));
      setOverrideState('confirming');
    }
  }

  async function confirmMerge() {
    if (!offer || disabledReason || mergeState !== 'confirming') return;
    const headSha = data?.headSha ?? null;
    setMergeState('merging');
    setDialogError(null);
    try {
      const merged = normalizePromotionMerge(
        await qaPromotionRepository.mergePromotion(projectId),
      );
      settle(
        merged.merged
          ? { kind: 'merged', result: merged, headSha }
          : { kind: 'refused', result: merged },
        true,
      );
    } catch (cause) {
      const error = promotionMergeError(cause);
      if (!mergeErrorClosesDialog(error)) {
        setDialogError(error.message);
        setMergeState('confirming');
        return;
      }
      settle({ kind: 'error', error }, mergeErrorRefreshesStatus(error));
    }
  }

  return {
    status: enabled ? loadStatus(current) : 'unavailable',
    data,
    error: current?.error ?? null,
    refreshing: Boolean(current && current.nonce !== nonce),
    canMerge: offer,
    disabledReason,
    mergeState,
    dialogError,
    outcome,
    signInHref: qaSignInHref(projectId),
    openConfirm,
    cancelConfirm: () => {
      if (mergeState === 'merging') return;
      setMergeState('idle');
      setDialogError(null);
    },
    confirmMerge,
    dismissOutcome: () => setOutcome(null),
    reload,
    canOverride: overrideOffer,
    overrideState,
    overrideReason,
    setOverrideReason: (reason: string) => {
      setOverrideReason(reason);
      setOverrideError(null);
    },
    overrideError,
    openOverride: () => {
      if (!overrideOffer || overrideState !== 'idle') return;
      setOverrideError(null);
      setOverrideState('confirming');
    },
    cancelOverride: () => {
      if (overrideState === 'merging') return;
      setOverrideState('idle');
      setOverrideError(null);
    },
    confirmOverride,
  };
}
