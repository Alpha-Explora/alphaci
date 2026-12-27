'use client';

import { repositoryAddressHint } from '../model/setup-review-rules';
import { githubOrgLogin, repoNamePlaceholder } from '../model/setup-tab-rules';
import {
  ProjectBlockerNote,
  ProjectChoiceField,
} from './setup-project-choice-field';
import { ProjectNameField } from './setup-project-name-field';
import { PipelineSettings } from './setup-wizard-pipeline';
import type { WizardStepProps } from './setup-wizard-props';
import { RepoShapeField, StackFields } from './setup-wizard-stack';
import { WizardCard } from './wizard-card';

function ProjectRow({
  form,
  joinedProjectName,
  projectChoice,
  projectBlocker,
}: Readonly<
  Pick<
    WizardStepProps,
    'form' | 'joinedProjectName' | 'projectChoice' | 'projectBlocker'
  >
>) {
  const askForName = projectChoice === null && joinedProjectName === null;
  if (!projectChoice && !askForName && !projectBlocker) return null;
  return (
    <div className="wizard-field wizard-field--full">
      {projectChoice ? <ProjectChoiceField choice={projectChoice} /> : null}
      {askForName ? (
        <ProjectNameField
          joinedProjectName={null}
          value={form.projectName}
          onChange={form.setProjectName}
          serverError={form.projectNameError}
        />
      ) : null}
      <ProjectBlockerNote blocker={projectBlocker} />
    </div>
  );
}

export function SetupWizardRepository({
  form,
  github,
  joinedProjectName,
  projectChoice,
  projectBlocker,
  projectCatalog,
}: Readonly<WizardStepProps>) {
  return (
    <div className="wizard-columns">
      <WizardCard title="Repository">
        <div className="wizard-grid">
          <ProjectRow
            form={form}
            joinedProjectName={joinedProjectName}
            projectChoice={projectChoice}
            projectBlocker={projectBlocker}
          />
          <RepositoryNameField
            form={form}
            github={github}
            projectCatalog={projectCatalog}
          />
          <VisibilityField form={form} />
        </div>
      </WizardCard>
      <WizardCard title="Stack and pipeline">
        <div className="wizard-grid">
          <RepoShapeField projectCatalog={projectCatalog} />
          <StackFields form={form} projectCatalog={projectCatalog} />
          <PipelineSettings form={form} projectCatalog={projectCatalog} />
        </div>
      </WizardCard>
    </div>
  );
}

function RepositoryNameField({
  form,
  github,
  projectCatalog,
}: Readonly<Pick<WizardStepProps, 'form' | 'github' | 'projectCatalog'>>) {
  return (
    <div className="wizard-field wizard-field--full">
      <label className="wizard-field__label" htmlFor="repo-name">
        Repository name
      </label>
      <input
        id="repo-name"
        value={form.repoName}
        onChange={(event) => form.setRepoName(event.target.value)}
        placeholder={repoNamePlaceholder(
          projectCatalog.selectedProjectType?.runtime,
        )}
        className="premium-input"
        aria-describedby="repo-name-hint"
        autoComplete="off"
      />
      <p id="repo-name-hint" className="wizard-field__hint">
        {repositoryAddressHint({
          owner: githubOrgLogin(github.allRepositoriesAccount?.accountLogin),
          repoName: form.repoName,
          isMultiRepoShape: projectCatalog.isMultiRepoShape,
        })}
      </p>
    </div>
  );
}

function VisibilityField({ form }: Readonly<Pick<WizardStepProps, 'form'>>) {
  return (
    <div className="wizard-field wizard-field--full">
      <label className="wizard-field__label" htmlFor="repo-visibility">
        Visibility
      </label>
      <select
        id="repo-visibility"
        value={form.visibility}
        onChange={(event) =>
          form.setVisibility(event.target.value as 'private' | 'public')
        }
        className="premium-input"
      >
        <option value="private">Private</option>
        <option value="public">Public</option>
      </select>
    </div>
  );
}
