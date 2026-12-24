'use client';

import { useCallback, useEffect, useState } from 'react';

import type { AppRole } from '@/shared/api/contracts';

import { requirementsRepository } from '../../data/requirements-repository';
import {
  useCurrentIterationViewModel,
  useIterationEpoch,
  type CurrentIterationViewModel,
} from '../../iteration';
import { lockedIterationNumber } from '../../model/iteration-rules';
import type { ProjectIteration } from '../../model/iteration-types';
import {
  removeRequirementItem,
  requirementsOfKind,
  resolveRequirementPermissions,
  upsertRequirement,
  upsertRequirementItem,
  type RequirementPermissions,
} from '../../model/requirement-rules';
import type {
  ProjectRequirements,
  Requirement,
  RequirementItem,
  RequirementsStatus,
} from '../../model/requirement-types';
import { errorStatus } from '../../model/wire-readers';
import { useLatestRequestSequence } from '@shared/async/latest-request-sequence';

export interface ProjectRequirementsViewModel {
  status: RequirementsStatus;
  error: string | null;
  functional: Requirement[];
  system: Requirement[];
  permissions: RequirementPermissions;
  lockedIteration: ProjectIteration | null;
  reload: () => void;
  applyRequirement: (requirement: Requirement) => void;
  applyItem: (item: RequirementItem) => void;
  removeItem: (requirementId: string, itemId: string) => void;
}

interface LoadResult {
  key: string;
  data: ProjectRequirements | null;
  error: string | null;
}

const LOAD_ERROR =
  "This Project's requirements could not be loaded. Try again in a moment.";
const MISSING_ERROR =
  'This Project could not be found, or you are no longer in its team.';

const LOCKED: RequirementPermissions = {
  canManage: false,
  canSetProgress: false,
};

function permissionsFor(
  data: ProjectRequirements | null,
  appRole: AppRole | null | undefined,
  lockedIteration: ProjectIteration | null,
): RequirementPermissions {
  return lockedIteration === null
    ? resolveRequirementPermissions(data, appRole)
    : LOCKED;
}

function lockedFrom(
  iteration: CurrentIterationViewModel,
): ProjectIteration | null {
  const current = iteration.current?.iteration ?? null;
  return current && lockedIterationNumber(current) !== null ? current : null;
}

function loadStatus(result: LoadResult | null): RequirementsStatus {
  if (!result) return 'loading';
  return result.error ? 'error' : 'ready';
}

export function useProjectRequirementsViewModel(options: {
  deliveryProjectId: string;
  enabled: boolean;
  appRole: AppRole | null | undefined;
}): ProjectRequirementsViewModel {
  const { deliveryProjectId, enabled, appRole } = options;
  const [nonce, setNonce] = useState(0);
  const [result, setResult] = useState<LoadResult | null>(null);
  const requests = useLatestRequestSequence();
  const key = deliveryProjectId;
  const epoch = useIterationEpoch(deliveryProjectId);

  useEffect(() => {
    if (!enabled || !deliveryProjectId) return;
    const lease = requests.begin();
    requirementsRepository
      .listForProject(deliveryProjectId)
      .then((data) => {
        if (lease.isCurrent()) setResult({ key, data, error: null });
      })
      .catch((cause: unknown) => {
        if (!lease.isCurrent()) return;
        setResult({
          key,
          data: null,
          error: errorStatus(cause) === 404 ? MISSING_ERROR : LOAD_ERROR,
        });
      });
  }, [enabled, deliveryProjectId, key, nonce, epoch, requests]);

  const reload = useCallback(() => setNonce((value) => value + 1), []);
  useEffect(() => {
    if (!enabled) return;
    window.addEventListener('focus', reload);
    return () => window.removeEventListener('focus', reload);
  }, [enabled, reload]);

  const current = result?.key === key ? result : null;
  const data = current?.data ?? null;
  const requirements = data?.requirements ?? [];
  const iteration = useCurrentIterationViewModel({
    deliveryProjectId,
    enabled,
  });
  const lockedIteration = lockedFrom(iteration);

  const update = useCallback(
    (change: (list: Requirement[]) => Requirement[]) =>
      setResult((previous) =>
        previous?.data
          ? {
              ...previous,
              data: {
                ...previous.data,
                requirements: change(previous.data.requirements),
              },
            }
          : previous,
      ),
    [],
  );

  return {
    status: loadStatus(current),
    error: current?.error ?? null,
    functional: requirementsOfKind(requirements, 'functional'),
    system: requirementsOfKind(requirements, 'system'),
    permissions: permissionsFor(data, appRole, lockedIteration),
    lockedIteration,
    reload,
    applyRequirement: (saved) =>
      update((list) => upsertRequirement(list, saved)),
    applyItem: (item) =>
      update((list) => upsertRequirementItem(list, item.requirementId, item)),
    removeItem: (requirementId, itemId) =>
      update((list) => removeRequirementItem(list, requirementId, itemId)),
  };
}
