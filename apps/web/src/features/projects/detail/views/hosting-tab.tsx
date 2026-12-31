'use client';

import './hosting.css';

import { useId } from 'react';

import { ProjectDomainsPanel } from '@/features/projects/domains';
import { isMobileTemplate } from '@/features/projects/mobile-builds';
import type {
  DeploymentTarget,
  EnvVarMetadata,
  ProvisionedProject,
} from '@/features/projects';
import type {
  AppRole,
  ProjectDeploymentHistoryItem,
} from '@/shared/api/contracts';
import { shortCommitSha } from '../../model/projects-rules';
import {
  canRollBackTo,
  liveDeployId,
  rollbackHold,
} from '../model/deploy-rollback-rules';
import {
  environmentScopeBranch,
  hostingEmptyBody,
  type HostingEmptyBody,
  type HostingEnvironmentKind,
} from '../model/hosting-environment-rules';
import {
  canManageEnvVars,
  canManageHosting,
  HOSTING_ROLE_NOTE,
} from '../model/project-detail-tab-rules';
import { providerDisplayName } from '../model/provider-urls';
import {
  useDeploymentTargetsViewModel,
  type DeploymentTargetsViewModel,
} from '../view-models/use-deployment-targets-view-model';
import { useEnvVariablesEditor } from '../view-models/use-env-variables-editor-view-model';
import { useHostingTabViewModel } from '../view-models/use-hosting-tab-view-model';
import type { ProjectDetailTabsViewModel } from '../view-models/use-project-detail-tabs-view-model';
import { useProjectEnvProvisioning } from '../view-models/use-project-env-provisioning-view-model';
import { HostingDeploymentCard } from './hosting-deployment-card';
import type { RollbackControls } from './hosting-rollback';
import {
  environmentPanelId,
  environmentTabId,
  HostingEnvironmentSwitcher,
} from './hosting-environment-switcher';
import {
  HostingServiceHeader,
  HostingServiceSelector,
} from './hosting-service-header';
import {
  HostingVariablesCard,
  type ManagedVariables,
} from './hosting-variables-card';
import { EnvironmentOperationsPanel } from './environment-operations-panel';
import { ProjectEnvPanel } from './project-env-panel';

type TabProps = Readonly<{
  project: ProvisionedProject;
  vm: ProjectDetailTabsViewModel;
  dangerZone?: React.ReactNode;
}>;

export function HostingTab({ project, vm }: TabProps) {
  if (
    vm.mobileBuildsEnabled &&
    isMobileTemplate(project.templateId) &&
    vm.deploymentTargets.length === 0
  )
    return <MobileHosting onOpenBuilds={() => vm.setTab('overview')} />;
  return (
    <div className="hosting-tab">
      <EnvironmentOperationsPanel
        appRole={vm.appRole}
        projectId={project.id}
        workspaceId={project.workspaceId ?? null}
        targets={vm.deploymentTargets}
      />
      <HostingContent project={project} vm={vm} />
    </div>
  );
}

function MobileHosting({
  onOpenBuilds,
}: Readonly<{ onOpenBuilds: () => void }>) {
  return (
    <section
      className="hosting-card hosting-empty"
      aria-labelledby="hosting-mobile-heading"
    >
      <h3 className="hosting-empty__title" id="hosting-mobile-heading">
        A mobile app needs no hosting
      </h3>
      <p className="hosting-quiet">
        Its APKs are under Mobile builds on Overview.
      </p>
      <div>
        <button type="button" className="primary-button" onClick={onOpenBuilds}>
          Open Mobile builds
        </button>
      </div>
    </section>
  );
}

function HostingContent({ project, vm }: TabProps) {
  if (!vm.deploymentTargets.length)
    return <HostingEmptyState project={project} vm={vm} />;
  if (
    canManageEnvVars(vm.appRole) &&
    vm.envProvisioningEnabled &&
    project.status === 'provisioned'
  ) {
    return <ManagedHosting project={project} vm={vm} />;
  }
  return (
    <HostingLayout
      project={project}
      vm={vm}
      metadata={vm.envMetadata}
      managed={null}
      showVariables={canManageEnvVars(vm.appRole)}
    />
  );
}

function ManagedHosting({ project, vm }: TabProps) {
  const env = useProjectEnvProvisioning(project.id, true, true);
  const editor = useEnvVariablesEditor(env);
  return (
    <HostingLayout
      project={project}
      vm={vm}
      metadata={env.metadata}
      managed={{ env, editor }}
      showVariables
    />
  );
}

function HostingLayout({
  project,
  vm,
  metadata,
  managed,
  showVariables,
}: Readonly<{
  project: ProvisionedProject;
  vm: ProjectDetailTabsViewModel;
  metadata: EnvVarMetadata[];
  managed: ManagedVariables | null;
  showVariables: boolean;
}>) {
  const idPrefix = useId();
  const hosting = useHostingTabViewModel({
    projectId: project.id,
    targets: vm.deploymentTargets,
    metadata,
    deployments: vm.deployments,
    deploymentsError: vm.deploymentsError,
    reloadDeployments: vm.reloadDeployments,
    previewsEnabled: vm.previewDeploymentsEnabled,
    initialTargetId: vm.logFocus?.targetId ?? null,
  });
  const targetsVm = useDeploymentTargetsViewModel({
    projectId: project.id,
    targets: vm.deploymentTargets,
    appRole: vm.appRole,
    onDetached: vm.handleTargetDetached,
    onTargetChanged: vm.handleTargetChanged,
    onDeploysChanged: vm.reloadDeployments,
  });
  const { target, environment } = hosting;
  const scope = {
    targetId: target.id,
    lane: environment.lane,
    branch: environmentScopeBranch(environment, hosting.previewBranch),
  };

  function closeForm() {
    managed?.editor.setIsAddingVariable(false);
  }

  return (
    <div className="hosting-tab">
      <HostingServiceSelector
        targets={hosting.targets}
        selectedId={target.id}
        onSelect={(targetId) => {
          closeForm();
          hosting.selectTarget(targetId);
        }}
      />
      <HostingServiceHeader
        key={target.id}
        target={target}
        projectId={project.id}
        appRole={vm.appRole}
        managementEnabled={vm.projectTargetManagementEnabled}
        vm={targetsVm}
        logFocus={vm.logFocus}
        notice={hosting.notice}
        onRetry={hosting.retry}
      />
      <HostingEnvironmentSwitcher
        environments={hosting.environments}
        selected={environment.kind}
        idPrefix={idPrefix}
        onSelect={(kind: HostingEnvironmentKind) => {
          closeForm();
          hosting.selectEnvironment(kind);
        }}
      />
      <div
        className={`hosting-columns${showVariables ? '' : ' hosting-columns--single'}`}
        role="tabpanel"
        id={environmentPanelId(idPrefix)}
        aria-labelledby={environmentTabId(idPrefix, environment.kind)}
      >
        <HostingDeploymentCard
          target={target}
          environment={environment}
          previews={hosting.previews}
          deploys={hosting.deploys}
          allDeploys={hosting.allDeploys}
          history={{
            enabled:
              vm.deploymentHistoryEnabled &&
              vm.overview?.capabilities.deploymentHistory === true,
            response: vm.deployments,
          }}
          onOpenPullRequest={
            vm.visibleTabs.includes('pulls') ? vm.openPullRequest : undefined
          }
          domains={
            environment.kind === 'production' ? (
              <HostingDomains project={project} vm={vm} />
            ) : null
          }
          rollback={rollbackControlsFor({
            target,
            targetsVm,
            appRole: vm.appRole,
            deploys: hosting.allDeploys,
          })}
        />
        {showVariables ? (
          <HostingVariablesCard
            scope={scope}
            environment={environment}
            onPreviewBranchChange={(branch) => {
              closeForm();
              hosting.selectPreviewBranch(branch);
            }}
            metadata={metadata}
            managed={managed}
            providerName={providerDisplayName(target.provider)}
            focus={vm.hostingFocus === 'variables'}
          />
        ) : null}
      </div>
    </div>
  );
}

function rollbackControlsFor(input: {
  target: DeploymentTarget;
  targetsVm: DeploymentTargetsViewModel;
  appRole: AppRole | undefined;
  deploys: ReadonlyArray<ProjectDeploymentHistoryItem>;
}): RollbackControls | null {
  const { target, targetsVm } = input;
  const actions = targetsVm.targetActions[target.id];
  const hold = rollbackHold(target);
  if (!actions?.actions.rollback && !hold) return null;
  const allowed = canManageHosting(input.appRole);
  const liveId = liveDeployId(target, input.deploys);
  return {
    offers: (deploy) =>
      canRollBackTo({ allowed, actions, target, deploy, liveId }),
    hold,
    canResume: allowed && hold !== null,
    busy: targetsVm.rollingBackTargetId === target.id,
    rollback: (deploy, reason) =>
      targetsVm.rollback(
        target,
        { id: deploy.id, sha: shortCommitSha(deploy.commitSha) },
        reason,
      ),
    resume: () => targetsVm.resumeDeploys(target),
  };
}

function HostingDomains({ project, vm }: TabProps) {
  if (!vm.envProvisioningEnabled) return null;
  return (
    <div className="hosting-section">
      <h5 className="hosting-section__title" id="hosting-domains-heading">
        Custom domains
      </h5>
      <ProjectDomainsPanel
        canManage={canManageHosting(vm.appRole)}
        enabled
        projectId={project.id}
        targets={vm.deploymentTargets.map(domainTargetOption)}
        collapseAddForm
        showReadOnlyNote={false}
      />
    </div>
  );
}

function domainTargetOption(target: DeploymentTarget): {
  id: string;
  label: string;
} {
  return {
    id: target.id,
    label: `${providerDisplayName(target.provider)} · ${target.providerProjectName}`,
  };
}

function HostingEmptyState({ project, vm }: TabProps) {
  const body = hostingEmptyBody({
    canManage: canManageHosting(vm.appRole),
    envProvisioningEnabled: vm.envProvisioningEnabled,
    provisioned: project.status === 'provisioned',
  });
  return (
    <section
      className="hosting-card hosting-empty"
      aria-labelledby="hosting-empty-heading"
    >
      <h3 className="hosting-empty__title" id="hosting-empty-heading">
        Host this repository
      </h3>
      <p className="hosting-quiet">
        main publishes to Production, uat gets its own address for QA, and other
        branches get previews.
      </p>
      <EmptyStateBody body={body} project={project} vm={vm} />
    </section>
  );
}

function EmptyStateBody({
  body,
  project,
  vm,
}: Readonly<{
  body: HostingEmptyBody;
  project: ProvisionedProject;
  vm: ProjectDetailTabsViewModel;
}>) {
  if (body === 'create') {
    return (
      <ProjectEnvPanel
        onTargetCreated={vm.handleTargetCreated}
        project={project}
        section="hosting"
      />
    );
  }
  return <p className="env-empty-state">{EMPTY_NOTES[body]}</p>;
}

const EMPTY_NOTES: Record<Exclude<HostingEmptyBody, 'create'>, string> = {
  role_forbidden: HOSTING_ROLE_NOTE,
  disabled: 'Hosting service provisioning is not enabled.',
  not_provisioned:
    "A hosting service can be added once this repository's pipeline is set up.",
};
