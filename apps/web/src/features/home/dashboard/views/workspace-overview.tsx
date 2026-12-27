'use client';

import { motion } from 'framer-motion';

import {
  buildWorkspaceAttentionItems,
  computeRunStats,
  failedDeliveryProjects,
  isEmptyWorkspace,
  projectBadgeLabel,
  projectTone,
  shortRepoName,
  syncingAccessAssignments,
  workspacePortfolioCounts,
} from '../../model/home-rules';
import type {
  DeliveryPortfolioNode,
  GroupSummary,
  MyAssignedRepository,
  ProvisionedProject,
  RunGroup,
  RunStats,
  WorkspaceAttentionItem,
} from '../../model/home-types';
import { repoProjectIds } from '../../model/home-run-rules';
import { GetStartedJourney } from './get-started-journey';
import {
  DashboardMetric,
  EmptyLine,
  HomeBlock,
  HomeLine,
  InlineLink,
  ToneIcon,
} from './home-card';
import { Paged } from './home-paging';
import { sectionVariants } from './motion';
import { RunsBlock } from './pipeline-runs';

function WorkspaceMetricsRail({
  projects,
  group,
  deliveryProjectCount,
  repositoryCount,
  workflowHistoryCount,
  runs,
  loading,
  reduced,
}: Readonly<{
  projects: ProvisionedProject[];
  group: GroupSummary | null;
  deliveryProjectCount: number;
  repositoryCount: number;
  workflowHistoryCount: number;
  runs: RunGroup[];
  loading: boolean;
  reduced: boolean | null;
}>) {
  const groupLoading = loading && Boolean(group);
  return (
    <motion.section
      className="metrics-rail"
      aria-label="Workspace metrics"
      custom={1}
      variants={sectionVariants}
      initial={reduced ? false : 'hidden'}
      animate="visible"
    >
      <DashboardMetric
        value={projects.length}
        label="Projects"
        loading={loading}
        reduced={reduced}
        href="/workflows?tab=current"
      />
      <DashboardMetric
        value={group?.systemCount ?? 0}
        label="Systems"
        loading={groupLoading}
        reduced={reduced}
      />
      <DashboardMetric
        value={deliveryProjectCount}
        label="Team projects"
        loading={groupLoading}
        reduced={reduced}
      />
      <DashboardMetric
        value={repositoryCount}
        label="Repositories"
        loading={groupLoading}
        reduced={reduced}
      />
      <DashboardMetric
        value={workflowHistoryCount}
        label="Workflow files"
        loading={loading}
        reduced={reduced}
        href="/workflows?tab=current"
      />
      <DashboardMetric
        value={runs.length}
        label="Recent runs"
        loading={loading}
        reduced={reduced}
        href="/runs"
      />
    </motion.section>
  );
}

function TeamProjectsList({
  group,
  projects,
  loading,
  reduced,
}: Readonly<{
  group: GroupSummary | null;
  projects: ProvisionedProject[];
  loading: boolean;
  reduced: boolean | null;
}>) {
  return (
    <HomeBlock
      id="team-projects"
      title="Team projects"
      action={
        <InlineLink
          href={
            group ? `/groups/${group.id}/systems` : '/workflows?tab=current'
          }
        >
          All
        </InlineLink>
      }
      state={{ loading, error: null }}
      reduced={reduced}
      order={4}
    >
      <TeamProjectsBody projects={projects} />
    </HomeBlock>
  );
}

function TeamProjectsBody({
  projects,
}: Readonly<{ projects: ProvisionedProject[] }>) {
  if (!projects.length)
    return <EmptyLine>No projects in this workspace yet.</EmptyLine>;
  return (
    <Paged items={projects} rows="few" label="Team project pages">
      {(shown) => (
        <ul className="home-row-list">
          {shown.map((project) => (
            <li key={project.id}>
              <HomeLine
                href="/workflows?tab=current"
                icon={
                  <ToneIcon
                    tone={projectTone(project.status)}
                    label={projectBadgeLabel(project.status)}
                  />
                }
                title={shortRepoName(project.repoFullName)}
              />
            </li>
          ))}
        </ul>
      )}
    </Paged>
  );
}

function AttentionLinks({
  items,
}: Readonly<{ items: ReadonlyArray<WorkspaceAttentionItem> }>) {
  if (!items.length) return null;
  return (
    <p className="home-attention" role="status">
      {items.map((item) => (
        <InlineLink key={item.label} href={item.href}>
          {item.label}
        </InlineLink>
      ))}
    </p>
  );
}

function WorkspacePopulatedOverview({
  group,
  projects,
  runs,
  deliveryProjectCount,
  repositoryCount,
  workflowHistoryCount,
  loading,
  reduced,
  runStats,
  attentionItems,
}: Readonly<{
  group: GroupSummary | null;
  projects: ProvisionedProject[];
  runs: RunGroup[];
  deliveryProjectCount: number;
  repositoryCount: number;
  workflowHistoryCount: number;
  loading: boolean;
  reduced: boolean | null;
  runStats: RunStats;
  attentionItems: WorkspaceAttentionItem[];
}>) {
  return (
    <>
      <WorkspaceMetricsRail
        projects={projects}
        group={group}
        deliveryProjectCount={deliveryProjectCount}
        repositoryCount={repositoryCount}
        workflowHistoryCount={workflowHistoryCount}
        runs={runs}
        loading={loading}
        reduced={reduced}
      />

      {loading ? null : <AttentionLinks items={attentionItems} />}
      <div className="dashboard-main-grid">
        <RunsBlock
          id="team-runs"
          title="Latest runs"
          stats={runStats}
          runs={runs}
          emptyText="No runs yet."
          state={{ loading, error: null }}
          reduced={reduced}
          order={3}
          projectIds={repoProjectIds([], projects)}
        />

        <aside className="dashboard-side-col" aria-label="Team summary">
          <TeamProjectsList
            group={group}
            projects={projects}
            loading={loading}
            reduced={reduced}
          />
        </aside>
      </div>
    </>
  );
}

export function DashboardWorkspaceOverview({
  group,
  portfolio,
  assignments,
  projects,
  runs,
  workflowHistoryCount,
  loading,
  reduced,
}: Readonly<{
  group: GroupSummary | null;
  portfolio: DeliveryPortfolioNode[];
  assignments: MyAssignedRepository[];
  projects: ProvisionedProject[];
  runs: RunGroup[];
  workflowHistoryCount: number;
  loading: boolean;
  reduced: boolean | null;
}>) {
  const { deliveryProjectCount, repositoryCount } =
    workspacePortfolioCounts(portfolio);
  const failedProjects = failedDeliveryProjects(projects);
  const syncingAssignments = syncingAccessAssignments(assignments);
  const attentionItems = buildWorkspaceAttentionItems({
    failedProjectCount: failedProjects.length,
    syncingAssignmentCount: syncingAssignments.length,
    groupId: group?.id,
  });
  const empty = isEmptyWorkspace({
    loading,
    projectCount: projects.length,
    deliveryProjectCount,
  });
  const runStats = computeRunStats(runs);
  const flowClass = empty
    ? 'dashboard-flow dashboard-flow--empty'
    : 'dashboard-flow';

  if (empty) {
    return (
      <div className={flowClass}>
        <GetStartedJourney
          projects={projects}
          runs={runs}
          historyCount={workflowHistoryCount}
          reduced={reduced}
        />
      </div>
    );
  }

  return (
    <div className={flowClass}>
      <WorkspacePopulatedOverview
        group={group}
        projects={projects}
        runs={runs}
        deliveryProjectCount={deliveryProjectCount}
        repositoryCount={repositoryCount}
        workflowHistoryCount={workflowHistoryCount}
        loading={loading}
        reduced={reduced}
        runStats={runStats}
        attentionItems={attentionItems}
      />
    </div>
  );
}
