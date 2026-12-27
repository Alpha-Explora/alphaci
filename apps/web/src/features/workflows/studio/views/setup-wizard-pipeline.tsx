'use client';

import { pipelineSummary, runtimeLabel } from '../model/setup-review-rules';
import { stackRuntimeLabel } from '../model/setup-tab-rules';
import type { WizardStepProps } from './setup-wizard-props';

type PipelineProps = Readonly<Pick<WizardStepProps, 'form' | 'projectCatalog'>>;

function RecipeField({
  projectCatalog,
}: Readonly<Pick<PipelineProps, 'projectCatalog'>>) {
  const recipe = projectCatalog.selectedWorkflowRecipe;
  return (
    <div className="wizard-field wizard-field--full">
      <label className="wizard-field__label" htmlFor="workflow-recipe-select">
        Workflow recipe
      </label>
      <select
        id="workflow-recipe-select"
        value={projectCatalog.selectedWorkflowRecipeId}
        onChange={(event) =>
          projectCatalog.setSelectedWorkflowRecipeId(event.target.value)
        }
        disabled={projectCatalog.loadingProjectOptions}
        className="premium-input"
      >
        {projectCatalog.recipesForSelectedProject.map((option) => (
          <option key={option.id} value={option.id}>
            {option.label}
          </option>
        ))}
      </select>
      {recipe?.description ? (
        <p className="wizard-field__hint">{recipe.description}</p>
      ) : null}
    </div>
  );
}

function RuntimeField({ form, projectCatalog }: PipelineProps) {
  const projectType = projectCatalog.selectedProjectType;
  if ((projectType?.runtime ?? 'node') !== 'node') {
    return (
      <div className="wizard-field">
        <span className="wizard-field__label">Runtime</span>
        <span className="wizard-field__static">
          {stackRuntimeLabel(projectType)}
        </span>
      </div>
    );
  }
  return (
    <div className="wizard-field">
      <label className="wizard-field__label" htmlFor="node-version">
        Node version
      </label>
      <select
        id="node-version"
        value={form.nodeVersion}
        onChange={(event) => form.setNodeVersion(event.target.value)}
        className="premium-input"
      >
        <NodeVersionOptions versions={projectCatalog.nodeVersions} />
      </select>
    </div>
  );
}

function NodeVersionOptions({
  versions,
}: Readonly<{ versions: readonly { value: string; label: string }[] }>) {
  if (versions.length === 0) {
    return (
      <>
        <option value="20">Node 20 LTS (Iron)</option>
        <option value="22">Node 22 LTS (Jod)</option>
        <option value="24">Node 24 LTS (Noble)</option>
      </>
    );
  }
  return (
    <>
      {versions.map((version) => (
        <option key={version.value} value={version.value}>
          {version.label}
        </option>
      ))}
    </>
  );
}

function CoverageField({ form }: Readonly<Pick<PipelineProps, 'form'>>) {
  return (
    <div className="wizard-field">
      <label className="wizard-field__label" htmlFor="coverage-threshold">
        Minimum test coverage
      </label>
      <select
        id="coverage-threshold"
        value={form.coverageThreshold}
        onChange={(event) => form.setCoverageThreshold(event.target.value)}
        className="premium-input"
      >
        <option value="0">None (0%)</option>
        <option value="60">Basic (60%)</option>
        <option value="80">Standard (80%)</option>
        <option value="90">Strict (90%)</option>
        <option value="100">Full (100%)</option>
      </select>
      <p className="wizard-field__hint">Below this, the Quality stage fails.</p>
    </div>
  );
}

export function PipelineSettings({ form, projectCatalog }: PipelineProps) {
  const single = !(
    projectCatalog.isMicroservicesShape || projectCatalog.isMultiRepoShape
  );
  return (
    <details className="wizard-more wizard-field--full">
      <summary>
        <span className="wizard-more__title">Pipeline settings</span>
        <span className="wizard-more__meta">
          {pipelineSummary({
            recipe: single
              ? projectCatalog.selectedWorkflowRecipe?.label
              : undefined,
            runtime: runtimeLabel(
              projectCatalog.selectedProjectType,
              form.nodeVersion,
            ),
            coverage: form.coverageThreshold,
          })}
        </span>
      </summary>
      <div className="wizard-more__body wizard-grid">
        {single ? <RecipeField projectCatalog={projectCatalog} /> : null}
        <RuntimeField form={form} projectCatalog={projectCatalog} />
        <CoverageField form={form} />
      </div>
    </details>
  );
}
