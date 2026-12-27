'use client';

import type { ReactNode } from 'react';

import {
  environmentPathLine,
  hostingReviewLines,
} from '../model/hosting-choice-rules';
import { variableReviewLines } from '../model/deployment-provisioning-rules';
import { reviewProjectLabel } from '../model/project-name-rules';
import {
  pipelineSummary,
  reviewStackLines,
  runtimeLabel,
} from '../model/setup-review-rules';
import { githubOrgLogin } from '../model/setup-tab-rules';
import type { WizardStepProps } from './setup-wizard-props';
import { WizardCard } from './wizard-card';

function ReviewRow({
  details = [],
  label,
  children,
}: Readonly<{
  details?: readonly string[];
  label: string;
  children: ReactNode;
}>) {
  return (
    <div>
      <dt>{label}</dt>
      <dd>{children}</dd>
      {details.map((line) => (
        <dd className="repo-wizard-review__detail" key={line}>
          {line}
        </dd>
      ))}
    </div>
  );
}

export function SetupWizardReview({
  deploymentProvisioning,
  envProvisioningEnabled,
  form,
  github,
  hosting,
  joinedProjectName,
  projectCatalog,
}: Readonly<WizardStepProps>) {
  const owner = githubOrgLogin(github.allRepositoriesAccount?.accountLogin);
  const stack = reviewStackLines(projectCatalog, form);
  const hostedTargets = envProvisioningEnabled
    ? deploymentProvisioning.hostedPayload.targets
    : [];
  const variables =
    hosting.choice === 'hosted' ? variableReviewLines(hostedTargets) : [];
  const hostingLines = hostingReviewLines({
    choice: hosting.choice,
    environments: form.environments,
    hostedTargets,
    layout: hosting.layout,
    repoName: form.repoName,
  });

  return (
    <div className="wizard-columns repo-wizard-review">
      <WizardCard title="Repository">
        <dl className="repo-wizard-review__grid">
          <ReviewRow label="Project">
            {reviewProjectLabel(
              joinedProjectName !== null,
              joinedProjectName,
              form.projectName,
            )}
          </ReviewRow>
          <ReviewRow
            label="Repository"
            details={[form.visibility === 'public' ? 'Public' : 'Private']}
          >
            {owner}/{form.repoName || 'repository-name'}
          </ReviewRow>
          <ReviewRow label="Stack" details={stack.slice(1)}>
            {stack[0]}
          </ReviewRow>
          <ReviewRow label="Pipeline">
            {pipelineSummary({
              recipe:
                projectCatalog.selectedWorkflowRecipe?.label ?? 'Standard',
              runtime: runtimeLabel(
                projectCatalog.selectedProjectType,
                form.nodeVersion,
              ),
              coverage: form.coverageThreshold,
            })}
          </ReviewRow>
        </dl>
      </WizardCard>
      <WizardCard title="Hosting">
        <dl className="repo-wizard-review__grid">
          <ReviewRow label="Environments">
            {environmentPathLine(form.environments)}
          </ReviewRow>
          <ReviewRow label="Hosting" details={hostingLines.details}>
            {hostingLines.heading}
          </ReviewRow>
          {variables.length ? (
            <ReviewRow label="Variables" details={variables.slice(1)}>
              {variables[0]}
            </ReviewRow>
          ) : null}
        </dl>
      </WizardCard>
    </div>
  );
}
