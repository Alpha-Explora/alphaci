'use client';

import { useId, useState, type ReactNode } from 'react';

import type { DeploymentLogFocus } from '@/features/projects/deployment-logs';
import { previewKey, splitOverviewPreviews } from '../../model/projects-rules';
import type { ProjectBranchPreview } from '../../model/projects-types';
import { ActiveBranchesList } from './active-branches-list';
import {
  BranchPreviewsView,
  type BranchPreviewsViewProps,
} from './branch-previews-view';
import { EnvironmentSwitcher, environmentTabId } from './environment-switcher';
import { ProductionDeploymentCard } from './production-deployment-card';

const ACTIVE_BRANCH_ROWS = 5;
const BRANCHES_WITH_PRODUCTION = new Set(['main', 'uat']);

export type ProductionDeploymentViewProps = Pick<
  BranchPreviewsViewProps,
  'previews' | 'status' | 'error'
> & {
  aside?: ReactNode;
  projectId?: string;
  onOpenFullLogs?: (focus: DeploymentLogFocus) => void;
  onOpenPullRequest?: (pullRequestNumber: number) => void;
};

function TopRow({
  aside,
  children,
}: Readonly<{ aside: ReactNode; children?: ReactNode }>) {
  if (!aside && !children) return null;
  return (
    <div className="deploy-top">
      {children}
      {aside ? <div className="deploy-top__aside">{aside}</div> : null}
    </div>
  );
}

function EnvironmentCards({
  aside,
  cards,
  projectId,
  onOpenFullLogs,
}: Readonly<{
  aside: ReactNode;
  cards: ProjectBranchPreview[];
  projectId?: string;
  onOpenFullLogs?: (focus: DeploymentLogFocus) => void;
}>) {
  const idPrefix = useId();
  const panelId = `${idPrefix}-panel`;
  const [chosen, setChosen] = useState<string | null>(null);
  const shown =
    cards.find((preview) => previewKey(preview) === chosen) ?? cards[0];
  if (!shown) return null;
  const shownKey = previewKey(shown);

  return (
    <>
      <TopRow aside={aside}>
        <EnvironmentSwitcher
          environments={cards}
          idPrefix={idPrefix}
          onSelect={setChosen}
          panelId={panelId}
          selected={shownKey}
        />
      </TopRow>
      <div
        aria-labelledby={environmentTabId(idPrefix, shownKey)}
        id={panelId}
        role="tabpanel"
      >
        <ProductionDeploymentCard
          key={shownKey}
          onOpenFullLogs={onOpenFullLogs}
          preview={shown}
          projectId={projectId}
        />
      </div>
    </>
  );
}

export function ProductionDeploymentView({
  aside,
  previews,
  status,
  error,
  projectId,
  onOpenFullLogs,
  onOpenPullRequest,
}: Readonly<ProductionDeploymentViewProps>) {
  const { production, environments, branches } =
    status === 'ready'
      ? splitOverviewPreviews(previews)
      : { production: [], environments: [], branches: [] };
  const hasLiveProduction = production.some(
    (preview) => preview.status === 'ready' || preview.status === 'suspended',
  );
  const visibleBranches = hasLiveProduction
    ? branches.filter((preview) =>
        BRANCHES_WITH_PRODUCTION.has(preview.branch.toLowerCase()),
      )
    : branches;

  if (production.length === 0) {
    return (
      <section
        aria-labelledby="overview-previews-heading"
        className="deploy-cards"
      >
        <TopRow aside={aside} />
        <h4 className="ws-reported__head" id="overview-previews-heading">
          Branch previews
        </h4>
        <BranchPreviewsView
          error={error}
          limit={2}
          moreHref="the Hosting tab"
          previews={previews}
          status={status}
        />
      </section>
    );
  }

  return (
    <section aria-label="Deployments" className="deploy-cards">
      {environments.length > 0 ? (
        <EnvironmentCards
          aside={aside}
          cards={[...production, ...environments]}
          onOpenFullLogs={onOpenFullLogs}
          projectId={projectId}
        />
      ) : (
        <>
          <TopRow aside={aside} />
          {production.map((preview) => (
            <ProductionDeploymentCard
              key={previewKey(preview)}
              onOpenFullLogs={onOpenFullLogs}
              preview={preview}
              projectId={projectId}
            />
          ))}
        </>
      )}
      <ActiveBranchesList
        branches={visibleBranches}
        limit={ACTIVE_BRANCH_ROWS}
        onOpenPullRequest={onOpenPullRequest}
      />
    </section>
  );
}
