'use client';
import { QaImportControl } from '../../importing';

import './requirements.css';

import { motion, useReducedMotion } from 'framer-motion';
import { useEffect, useState, type ReactNode } from 'react';

import { LoadingRows } from '@/features/groups/workspace';
import type { AppRole } from '@/shared/api/contracts';

import { IterationNextStep } from '../../iteration';
import {
  useItemProgressViewModel,
  type ItemProgressViewModel,
} from '../../returned';
import {
  CHECKLIST_FILTERS,
  checklistFilterCounts,
  emptyFilterText,
  initialChecklistFilter,
  itemMatches,
  NO_VERDICTS,
  type ChecklistFilter,
  type ItemVerdicts,
} from '../../model/checklist-filter-rules';
import {
  deliveredIterationTitle,
  deliveredRequirementsText,
  type IterationNameInput,
} from '../../model/iteration-rules';
import {
  canSetVerification,
  kindCopy,
  SHOWN_REQUIREMENT_KINDS,
  type RequirementPermissions,
} from '../../model/requirement-rules';
import type {
  Requirement,
  RequirementKind,
} from '../../model/requirement-types';
import {
  useProjectRequirementsViewModel,
  type ProjectRequirementsViewModel,
} from '../view-models/use-project-requirements-view-model';
import {
  useRequirementDialogViewModel,
  type RequirementDialogViewModel,
} from '../view-models/use-requirement-dialog-view-model';
import { RequirementCard } from './requirement-card';
import {
  ArchiveRequirementDialog,
  RequirementDialog,
} from './requirement-dialog';
import { FeatureIcon, PlusIcon, SystemIcon } from './requirement-icons';

const EASE_OUT: [number, number, number, number] = [0.16, 1, 0.3, 1];

function roleLine(
  permissions: RequirementPermissions,
  appRole: AppRole | null | undefined,
): string {
  if (permissions.canManage) {
    return "You write the requirements. Developers move each item's Progress; the QA Team verifies them in QA testing.";
  }
  if (permissions.canSetProgress) {
    return "Move each item's Progress as you build it. Mark it Done when it is ready for QA.";
  }
  if (canSetVerification(appRole)) {
    return 'Developers mark items Done; you verify them in QA testing.';
  }
  return 'Requirements for every repository in this Project.';
}

function emptyCopy(kind: RequirementKind, canManage: boolean): string {
  const copy = kindCopy(kind);
  if (canManage) {
    return kind === 'functional'
      ? 'Describe what this Project must do as Features, each told as User stories with acceptance criteria. Developers can add repositories once the first Feature exists.'
      : 'Add the checks every repository must pass, such as security or performance baselines.';
  }
  return `${copy.empty} Your Product owner writes them.`;
}

function FilterChips({
  filter,
  counts,
  onChange,
}: Readonly<{
  filter: ChecklistFilter;
  counts: Record<ChecklistFilter, number>;
  onChange: (next: ChecklistFilter) => void;
}>) {
  if (counts.all === 0) return null;
  const active = CHECKLIST_FILTERS.find((entry) => entry.id === filter)!;
  return (
    <details className="rq-filter-menu">
      <summary className="rq-filter-menu__trigger">
        <span>Filter</span>
        <strong>{active.label}</strong>
        <span className="rq-filter__count">{counts[active.id]}</span>
      </summary>
      <div
        className="rq-filter-menu__options"
        role="group"
        aria-label="Filter items by progress"
      >
        {CHECKLIST_FILTERS.map((entry) => (
          <button
            key={entry.id}
            type="button"
            className="rq-filter"
            data-filter={entry.id}
            aria-pressed={filter === entry.id}
            data-has={String(counts[entry.id] > 0)}
            onClick={(event) => {
              onChange(entry.id);
              const menu = event.currentTarget.closest('details');
              if (menu) menu.open = false;
            }}
          >
            {entry.label}
            <span className="rq-filter__count">{counts[entry.id]}</span>
          </button>
        ))}
      </div>
    </details>
  );
}

function filteredRequirements(
  requirements: Requirement[],
  verdicts: ItemVerdicts,
  filter: ChecklistFilter,
): Requirement[] {
  if (filter === 'all') return requirements;
  return requirements.filter((requirement) =>
    requirement.items.some((item) => itemMatches(item, verdicts, filter)),
  );
}

function SectionTitle({
  kind,
  copy,
  titleId,
  count,
}: Readonly<{
  kind: RequirementKind;
  copy: ReturnType<typeof kindCopy>;
  titleId: string;
  count: number;
}>) {
  return (
    <>
      <span className="rq-section__icon" aria-hidden="true">
        {kind === 'functional' ? <FeatureIcon /> : <SystemIcon />}
      </span>
      <div className="rq-section__titles">
        <h3 className="rq-section__title" id={titleId}>
          {copy.section}
          <span className="rq-count">{count}</span>
        </h3>
        <p className="rq-section__lede">{copy.lede}</p>
      </div>
    </>
  );
}

function SectionHeading({
  kind,
  copy,
  titleId,
  count,
  filterable,
  canManage,
  onCreate,
  filter,
  tools,
}: Readonly<{
  kind: RequirementKind;
  copy: ReturnType<typeof kindCopy>;
  titleId: string;
  count: number;
  filterable: boolean;
  canManage: boolean;
  onCreate: () => void;
  filter?: ReactNode;
  tools?: ReactNode;
}>) {
  return (
    <div className="rq-section__head" data-compact={String(filterable)}>
      {filterable ? (
        <h3 className="rq-section__title rq-section__title--compact">
          {copy.plural}
          <span className="rq-count">{count}</span>
        </h3>
      ) : (
        <SectionTitle kind={kind} copy={copy} titleId={titleId} count={count} />
      )}
      {filter}
      <div className="rq-section__tools">
        {tools}
        {canManage && count > 0 ? (
          <button
            type="button"
            className="primary-button rq-section__create"
            onClick={onCreate}
          >
            <PlusIcon />
            {copy.create}
          </button>
        ) : null}
      </div>
    </div>
  );
}

function KindSection({
  kind,
  requirements: allRequirements,
  vm,
  dialog,
  progress,
  verdicts,
  filter,
  filterable,
  filterMenu,
  tools,
}: Readonly<{
  kind: RequirementKind;
  requirements: Requirement[];
  vm: ProjectRequirementsViewModel;
  dialog: RequirementDialogViewModel;
  progress: ItemProgressViewModel;
  verdicts: ItemVerdicts;
  filter: ChecklistFilter;
  filterable: boolean;
  filterMenu?: ReactNode;
  tools?: ReactNode;
}>) {
  const reduced = useReducedMotion();
  const copy = kindCopy(kind);
  const canManage = vm.permissions.canManage;
  const titleId = `rq-section-${kind}`;
  const requirements = filteredRequirements(allRequirements, verdicts, filter);
  return (
    <section
      className="rq-section"
      data-kind={kind}
      aria-label={filterable ? copy.section : undefined}
      aria-labelledby={filterable ? undefined : titleId}
    >
      <SectionHeading
        kind={kind}
        copy={copy}
        titleId={titleId}
        count={allRequirements.length}
        filterable={filterable}
        canManage={canManage}
        onCreate={() => dialog.openCreate(kind)}
        filter={filterMenu}
        tools={tools}
      />
      {allRequirements.length > 0 && requirements.length === 0 ? (
        <p className="rq-empty rq-empty--filtered">{emptyFilterText(filter)}</p>
      ) : null}
      {allRequirements.length === 0 ? (
        <div className="rq-empty">
          <p>{emptyCopy(kind, canManage)}</p>
          {canManage ? (
            <button
              type="button"
              className="primary-button"
              onClick={() => dialog.openCreate(kind)}
            >
              <PlusIcon />
              {kind === 'functional'
                ? 'Add the first Feature'
                : 'Add a System requirement'}
            </button>
          ) : null}
        </div>
      ) : null}
      {requirements.length > 0 ? (
        <div className="rq-cards">
          {requirements.map((requirement, index) => (
            <motion.div
              key={requirement.id}
              initial={reduced ? false : { opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{
                duration: 0.28,
                ease: EASE_OUT,
                delay: Math.min(index, 5) * 0.05,
              }}
            >
              <RequirementCard
                requirement={requirement}
                permissions={vm.permissions}
                progress={progress}
                onEdit={dialog.openEdit}
                onArchive={dialog.openArchive}
                onItem={vm.applyItem}
                onRemoved={vm.removeItem}
                onRequirement={vm.applyRequirement}
                onReload={vm.reload}
                verdicts={verdicts}
                filter={filter}
              />
            </motion.div>
          ))}
        </div>
      ) : null}
    </section>
  );
}

function DeliveredRequirements({
  iteration,
  deliveryProjectId,
  appRole,
  onOpenHistory,
}: Readonly<{
  iteration: IterationNameInput;
  deliveryProjectId: string;
  appRole: AppRole | null | undefined;
  onOpenHistory?: () => void;
}>) {
  return (
    <div className="rq-panel">
      <div className="rq-delivered" role="status">
        <p className="rq-delivered__title">
          {deliveredIterationTitle(iteration)}
        </p>
        <p className="rq-delivered__text">
          {deliveredRequirementsText(Boolean(onOpenHistory))}
        </p>
        {onOpenHistory ? (
          <button
            type="button"
            className="ghost-button"
            onClick={onOpenHistory}
          >
            View in Release
          </button>
        ) : null}
      </div>
      <IterationNextStep
        deliveryProjectId={deliveryProjectId}
        enabled
        appRole={appRole}
      />
    </div>
  );
}

function useChecklistFilter(filterable = false) {
  const [filter, setFilter] = useState<ChecklistFilter>(() =>
    filterable && typeof window !== 'undefined'
      ? initialChecklistFilter(window.location.hash)
      : 'all',
  );
  return { filter: filterable ? filter : 'all', setFilter };
}

function shouldOpenRequested(
  request: number,
  handled: number,
  vm: ProjectRequirementsViewModel,
): boolean {
  return (
    request > 0 &&
    request !== handled &&
    vm.status === 'ready' &&
    vm.permissions.canManage
  );
}

function useFeatureRequest(
  vm: ProjectRequirementsViewModel,
  dialog: RequirementDialogViewModel,
  request: number,
  onFeatureCount: ((count: number) => void) | undefined,
) {
  const [handledRequest, setHandledRequest] = useState(0);
  if (shouldOpenRequested(request, handledRequest, vm)) {
    setHandledRequest(request);
    dialog.openCreate('functional');
  }
  const featureCount = vm.status === 'ready' ? vm.functional.length : null;
  useEffect(() => {
    if (featureCount !== null) onFeatureCount?.(featureCount);
  }, [featureCount, onFeatureCount]);
}

export function ProjectRequirementsPanel({
  deliveryProjectId,
  appRole,
  enabled = true,
  kinds = SHOWN_REQUIREMENT_KINDS,
  newFeatureRequest = 0,
  onFeatureCount,
  onOpenHistory,
  verdicts,
  filterable,
}: Readonly<{
  deliveryProjectId: string;
  appRole: AppRole | null | undefined;
  enabled?: boolean;
  kinds?: ReadonlyArray<RequirementKind>;
  newFeatureRequest?: number;
  onFeatureCount?: (count: number) => void;
  onOpenHistory?: () => void;
  verdicts?: ItemVerdicts;
  filterable?: boolean;
}>) {
  const vm = useProjectRequirementsViewModel({
    deliveryProjectId,
    enabled,
    appRole,
  });
  const dialog = useRequirementDialogViewModel({
    deliveryProjectId,
    onSaved: vm.applyRequirement,
  });
  const progress = useItemProgressViewModel({ onSaved: vm.applyItem });
  useFeatureRequest(vm, dialog, newFeatureRequest, onFeatureCount);
  const { filter, setFilter } = useChecklistFilter(filterable);

  if (vm.status === 'loading') return <LoadingRows rows={3} />;
  if (vm.status === 'error' || vm.status === 'unavailable') {
    return (
      <div
        className="hier-state"
        role={vm.status === 'error' ? 'alert' : undefined}
      >
        <h3 className="hier-state-title">Requirements did not load</h3>
        <p className="hier-state-text">{vm.error}</p>
        <button type="button" className="ghost-button" onClick={vm.reload}>
          Try again
        </button>
      </div>
    );
  }
  if (vm.lockedIteration !== null) {
    return (
      <DeliveredRequirements
        iteration={vm.lockedIteration}
        deliveryProjectId={deliveryProjectId}
        appRole={appRole}
        onOpenHistory={onOpenHistory}
      />
    );
  }
  return (
    <ReadyRequirements
      deliveryProjectId={deliveryProjectId}
      vm={vm}
      dialog={dialog}
      progress={progress}
      kinds={kinds}
      appRole={appRole}
      verdicts={verdicts}
      filterable={filterable}
      filter={filter}
      onFilter={setFilter}
    />
  );
}

function kindRequirements(
  vm: ProjectRequirementsViewModel,
  kind: RequirementKind,
): Requirement[] {
  return kind === 'functional' ? vm.functional : vm.system;
}

function ReadyRequirements({
  deliveryProjectId,
  vm,
  dialog,
  progress,
  kinds,
  appRole,
  verdicts = NO_VERDICTS,
  filterable = false,
  filter,
  onFilter,
}: Readonly<{
  deliveryProjectId: string;
  vm: ProjectRequirementsViewModel;
  dialog: RequirementDialogViewModel;
  progress: ItemProgressViewModel;
  kinds: ReadonlyArray<RequirementKind>;
  appRole: AppRole | null | undefined;
  verdicts?: ItemVerdicts;
  filterable?: boolean;
  filter: ChecklistFilter;
  onFilter: (next: ChecklistFilter) => void;
}>) {
  const filterMenu = filterable ? (
    <FilterChips
      filter={filter}
      counts={checklistFilterCounts(
        kinds.flatMap((kind) => kindRequirements(vm, kind)),
        verdicts,
      )}
      onChange={onFilter}
    />
  ) : null;
  const importControl = vm.permissions.canManage ? (
    <QaImportControl
      key={deliveryProjectId}
      projectId={deliveryProjectId}
      mode="requirements"
      onImported={vm.reload}
    />
  ) : null;
  return (
    <div className="rq-panel">
      {!filterable ? (
        <p className="rq-panel__role">{roleLine(vm.permissions, appRole)}</p>
      ) : null}
      {kinds.map((kind, index) => (
        <KindSection
          key={kind}
          kind={kind}
          requirements={kindRequirements(vm, kind)}
          vm={vm}
          dialog={dialog}
          progress={progress}
          verdicts={verdicts}
          filter={filter}
          filterable={Boolean(filterable)}
          filterMenu={index === 0 ? filterMenu : null}
          tools={kind === 'functional' ? importControl : null}
        />
      ))}
      {vm.permissions.canManage ? (
        <>
          <RequirementDialog vm={dialog} />
          <ArchiveRequirementDialog vm={dialog} />
        </>
      ) : null}
    </div>
  );
}
