'use client';

import { useId } from 'react';

import { formatQuotaStatus } from '../model/workflow-studio-rules';
import {
  HOSTING_DESCRIPTIONS,
  renderVariablesBlockingFor,
  type HostingOption,
} from '../model/hosting-choice-rules';
import type { HostingChoiceState } from '../view-models/use-hosting-choice';
import { RENDER_VARIABLES_MISSING_MESSAGE } from '../model/create-target-rules';
import { firstHostProblem } from '../model/setup-delivery-rules';
import { DeploymentProvisioningSetup } from './deployment-provisioning-setup';
import { EnvironmentsPath } from './setup-wizard-environments';
import { SetupHostSelection } from './setup-host-selection';
import type { WizardStepProps } from './setup-wizard-props';
import { WizardCard } from './wizard-card';

function QuotaNotice({
  projectQuota,
}: Readonly<{ projectQuota: WizardStepProps['projectQuota'] }>) {
  if (!projectQuota) {
    return null;
  }
  return (
    <p className="wizard-notice" role="status">
      Project quota: {formatQuotaStatus(projectQuota)}
    </p>
  );
}

function RenderVariablesNotice({ missing }: Readonly<{ missing: boolean }>) {
  if (!missing) {
    return null;
  }
  return (
    <p className="wizard-notice wizard-notice--alert" role="alert">
      {RENDER_VARIABLES_MISSING_MESSAGE}
    </p>
  );
}

function HostProblemNotice({ problem }: Readonly<{ problem: string | null }>) {
  if (!problem) {
    return null;
  }
  return (
    <p className="wizard-notice wizard-notice--alert" role="status">
      Continue is off until the host problem above is fixed.
    </p>
  );
}

function HostingRadio({
  checked,
  name,
  noteId,
  onSelect,
  option,
}: Readonly<{
  checked: boolean;
  name: string;
  noteId: string;
  onSelect: () => void;
  option: HostingOption;
}>) {
  return (
    <label className="wizard-segmented__option" data-value={option.value}>
      <input
        type="radio"
        name={name}
        value={option.value}
        checked={checked}
        disabled={option.disabled}
        aria-describedby={option.reason ? noteId : undefined}
        onChange={onSelect}
      />
      <span>{option.label}</span>
    </label>
  );
}

function HostingChoiceField({
  hosting,
}: Readonly<{ hosting: HostingChoiceState }>) {
  const name = useId();
  const noteId = useId();
  const unavailable = hosting.options.find((option) => option.reason);
  return (
    <fieldset className="wizard-hosting">
      <legend className="wizard-field__label">Hosting</legend>
      <div className="wizard-segmented">
        {hosting.options.map((option) => (
          <HostingRadio
            key={option.value}
            checked={hosting.choice === option.value}
            name={name}
            noteId={noteId}
            onSelect={() => hosting.select(option.value)}
            option={option}
          />
        ))}
      </div>
      <p className="wizard-field__hint" data-testid="setup-hosting-description">
        {HOSTING_DESCRIPTIONS[hosting.choice]}
      </p>
      {unavailable ? (
        <p
          className="wizard-field__hint"
          id={noteId}
          data-testid="setup-hosting-unavailable"
        >
          {unavailable.label} is unavailable: {unavailable.reason}
        </p>
      ) : null}
    </fieldset>
  );
}

function DefaultHostingNote() {
  return (
    <p className="wizard-notice" role="status">
      AlphaCI sets up its default Render or Vercel target for this stack.
    </p>
  );
}

function HostedTargets({
  deploymentOwnershipMode,
  deploymentProvisioning,
  envProvisioningEnabled,
  projectCatalog,
  selectedProjectKind,
}: Readonly<
  Pick<
    WizardStepProps,
    | 'deploymentOwnershipMode'
    | 'deploymentProvisioning'
    | 'envProvisioningEnabled'
    | 'projectCatalog'
    | 'selectedProjectKind'
  >
>) {
  if (!envProvisioningEnabled) {
    return <DefaultHostingNote />;
  }
  return (
    <DeploymentProvisioningSetup
      ownershipMode={deploymentOwnershipMode}
      repoShape={projectCatalog.selectedRepoShapeId}
      selectedProjectKind={selectedProjectKind}
      value={deploymentProvisioning.request}
      onChange={deploymentProvisioning.setRequest}
    />
  );
}

export function SetupWizardDelivery({
  deploymentOwnershipMode,
  deploymentProvisioning,
  envProvisioningEnabled,
  form,
  hosting,
  hostProblems,
  hostSelection,
  projectCatalog,
  projectQuota,
  selectedProjectKind,
}: Readonly<WizardStepProps>) {
  const renderVariablesMissing = renderVariablesBlockingFor({
    choice: hosting.choice,
    provisioningOffered: envProvisioningEnabled,
    missing: deploymentProvisioning.hostedRenderVariablesMissing,
  });
  const hostProblem = firstHostProblem(hostProblems);
  return (
    <div className="wizard-delivery">
      <div
        className={
          hosting.choice === 'none'
            ? 'wizard-columns wizard-columns--single'
            : 'wizard-columns wizard-columns--hosting'
        }
      >
        <WizardCard title="Where it runs">
          <HostingChoiceField hosting={hosting} />
          <EnvironmentsPath
            choice={hosting.choice}
            environments={form.environments}
            layout={hosting.layout}
          />
        </WizardCard>
        {hosting.choice === 'onprem' ? (
          <SetupHostSelection
            environments={form.environments}
            hostProblems={hostProblems}
            hostSelection={hostSelection}
            onChange={form.setEnvironments}
            slots={hosting.onpremSlots}
            runtimes={hosting.onpremRuntimes}
          />
        ) : null}
        {hosting.choice === 'hosted' ? (
          <HostedTargets
            deploymentOwnershipMode={deploymentOwnershipMode}
            deploymentProvisioning={deploymentProvisioning}
            envProvisioningEnabled={envProvisioningEnabled}
            projectCatalog={projectCatalog}
            selectedProjectKind={selectedProjectKind}
          />
        ) : null}
      </div>
      <HostProblemNotice problem={hostProblem} />
      <QuotaNotice projectQuota={projectQuota} />
      <RenderVariablesNotice missing={renderVariablesMissing} />
    </div>
  );
}
