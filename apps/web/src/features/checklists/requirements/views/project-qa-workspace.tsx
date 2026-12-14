'use client';

import './requirements.css';

import { useCallback, useState } from 'react';

import type { AppRole } from '@/shared/api/contracts';

import { ProjectRunPanel, useProjectRunViewModel } from '../../studio';
import { TeamTodosCard } from '../../todos';
import { SemanticCoverageCard } from '../../semantic-coverage';
import { verdictsBySourceItem } from '../../model/checklist-filter-rules';
import {
  CHECKLIST_VIEW_LABELS,
  checklistViewFor,
  type ChecklistView,
} from '../../model/checklist-view-rules';
import { ProjectRequirementsPanel } from './project-requirements-panel';

function RunView({
  deliveryProjectId,
  appRole,
  onOpenHistory,
}: Readonly<{
  deliveryProjectId: string;
  appRole: AppRole | null | undefined;
  onOpenHistory?: () => void;
}>) {
  const vm = useProjectRunViewModel({ deliveryProjectId, enabled: true });
  return (
    <ProjectRunPanel
      deliveryProjectId={deliveryProjectId}
      vm={vm}
      appRole={appRole}
      onOpenHistory={onOpenHistory}
      checklistMode
    />
  );
}

function ChecklistWithVerdicts({
  deliveryProjectId,
  appRole,
  onOpenHistory,
  newFeatureRequest,
  onFeatureCount,
}: Readonly<{
  deliveryProjectId: string;
  appRole: AppRole | null | undefined;
  onOpenHistory?: () => void;
  newFeatureRequest?: number;
  onFeatureCount?: (count: number) => void;
}>) {
  const run = useProjectRunViewModel({ deliveryProjectId, enabled: true });
  return (
    <ProjectRequirementsPanel
      deliveryProjectId={deliveryProjectId}
      appRole={appRole}
      newFeatureRequest={newFeatureRequest}
      onFeatureCount={onFeatureCount}
      onOpenHistory={onOpenHistory}
      verdicts={verdictsBySourceItem(run.run)}
      filterable
    />
  );
}

function ProjectCards({
  deliveryProjectId,
  view,
  featureCount,
}: Readonly<{
  deliveryProjectId: string;
  view: ChecklistView;
  featureCount: number | null;
}>) {
  const showsCoverage = view !== 'developer' && featureCount !== 0;
  return (
    <>
      <TeamTodosCard deliveryProjectId={deliveryProjectId} />
      {showsCoverage ? (
        <SemanticCoverageCard deliveryProjectId={deliveryProjectId} />
      ) : null}
    </>
  );
}

export function ProjectQaWorkspace({
  deliveryProjectId,
  projectName,
  appRole,
  enabled = true,
  newFeatureRequest = 0,
  onFeatureCount,
  onOpenHistory,
}: Readonly<{
  deliveryProjectId: string;
  projectName: string;
  appRole: AppRole | null | undefined;
  enabled?: boolean;
  newFeatureRequest?: number;
  onFeatureCount?: (count: number) => void;
  onOpenHistory?: () => void;
}>) {
  const [seenRequest, setSeenRequest] = useState(newFeatureRequest);
  const [pendingRequest, setPendingRequest] = useState(newFeatureRequest);
  const [featureCount, setFeatureCount] = useState<number | null>(null);
  const noteFeatureCount = useCallback(
    (count: number) => {
      setFeatureCount(count);
      onFeatureCount?.(count);
    },
    [onFeatureCount],
  );
  if (newFeatureRequest !== seenRequest) {
    setSeenRequest(newFeatureRequest);
    setPendingRequest(newFeatureRequest);
  }
  if (!enabled || !deliveryProjectId) return null;
  const view = checklistViewFor(appRole);

  return (
    <section
      className="rq-workspace"
      aria-label={`QA for ${projectName}`}
      data-view={view}
    >
      <div
        className="rq-tabpanel rq-workspace__main"
        role="region"
        aria-label={CHECKLIST_VIEW_LABELS[view]}
      >
        {view === 'author' ? (
          <ChecklistWithVerdicts
            deliveryProjectId={deliveryProjectId}
            appRole={appRole}
            newFeatureRequest={pendingRequest}
            onFeatureCount={noteFeatureCount}
            onOpenHistory={onOpenHistory}
          />
        ) : null}
        {view === 'qa' ? (
          <RunView
            deliveryProjectId={deliveryProjectId}
            appRole={appRole}
            onOpenHistory={onOpenHistory}
          />
        ) : null}
        {view === 'developer' ? (
          <ChecklistWithVerdicts
            deliveryProjectId={deliveryProjectId}
            appRole={appRole}
            onOpenHistory={onOpenHistory}
          />
        ) : null}
      </div>
      <div className="rq-workspace__aside">
        <ProjectCards
          deliveryProjectId={deliveryProjectId}
          view={view}
          featureCount={featureCount}
        />
      </div>
    </section>
  );
}
