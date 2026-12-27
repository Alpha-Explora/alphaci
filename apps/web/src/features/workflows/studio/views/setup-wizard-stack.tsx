'use client';

import { useId } from 'react';

import type { ProjectTypeOption } from '@/shared/api/contracts';
import {
  isOfferedRepoShape,
  repoPrefixedPlaceholder,
} from '../model/setup-tab-rules';
import type { ProjectOptionsCatalogState } from '../view-models/use-project-options-catalog';
import type { WizardStepProps } from './setup-wizard-props';

type StackProps = Readonly<Pick<WizardStepProps, 'form' | 'projectCatalog'>>;

export function RepoShapeField({
  projectCatalog,
}: Readonly<{ projectCatalog: ProjectOptionsCatalogState }>) {
  const hintId = useId();
  const shapes = projectCatalog.allRepoShapes.filter(isOfferedRepoShape);
  const selected = shapes.find(
    (shape) => shape.id === projectCatalog.selectedRepoShapeId,
  );
  if (shapes.length < 2) return null;
  return (
    <fieldset className="wizard-hosting wizard-field--full">
      <legend className="wizard-field__label">What are you creating?</legend>
      <div className="wizard-segmented">
        {shapes.map((shape) => (
          <label className="wizard-segmented__option" key={shape.id}>
            <input
              type="radio"
              name="repo-shape"
              value={shape.id}
              checked={shape.id === projectCatalog.selectedRepoShapeId}
              disabled={projectCatalog.loadingProjectOptions}
              aria-describedby={hintId}
              onChange={() => projectCatalog.setSelectedRepoShapeId(shape.id)}
            />
            <span>{shape.label}</span>
          </label>
        ))}
      </div>
      <p className="wizard-field__hint" id={hintId}>
        {selected?.description}
      </p>
    </fieldset>
  );
}

function StackSelect({
  emptyOption,
  id,
  label,
  loading,
  onChange,
  types,
  value,
  wide = false,
}: Readonly<{
  emptyOption?: { id: string; label: string };
  id: string;
  label: string;
  loading: boolean;
  onChange: (value: string) => void;
  types: readonly ProjectTypeOption[];
  value: string;
  wide?: boolean;
}>) {
  return (
    <div className={wide ? 'wizard-field wizard-field--full' : 'wizard-field'}>
      <label className="wizard-field__label" htmlFor={id}>
        {label}
      </label>
      <select
        id={id}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        disabled={loading}
        className="premium-input"
      >
        {types.map((type) => (
          <option key={type.id} value={type.id}>
            {type.label}
          </option>
        ))}
        {types.length === 0 && emptyOption ? (
          <option value={emptyOption.id}>{emptyOption.label}</option>
        ) : null}
      </select>
    </div>
  );
}

function TextField({
  hint,
  id,
  label,
  onChange,
  placeholder,
  value,
}: Readonly<{
  hint?: string;
  id: string;
  label: string;
  onChange: (value: string) => void;
  placeholder: string;
  value: string;
}>) {
  return (
    <div className="wizard-field">
      <label className="wizard-field__label" htmlFor={id}>
        {label}
      </label>
      <input
        id={id}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        className="premium-input"
      />
      {hint ? <p className="wizard-field__hint">{hint}</p> : null}
    </div>
  );
}

function BackendFields({ form, projectCatalog }: StackProps) {
  return (
    <fieldset className="wizard-pair__service">
      <legend>Backend</legend>
      <StackSelect
        id="backend-project-type-select"
        label="Stack"
        value={form.backendProjectTypeId}
        onChange={form.setBackendProjectTypeId}
        loading={projectCatalog.loadingProjectOptions}
        types={projectCatalog.backendProjectTypes}
        emptyOption={{ id: 'nestjs', label: 'NestJS' }}
      />
      <TextField
        id="backend-service-name"
        label="Service name"
        value={form.backendServiceName}
        onChange={form.setBackendServiceName}
        placeholder={repoPrefixedPlaceholder(
          form.repoName,
          'backend',
          'my-app-backend',
        )}
      />
      {projectCatalog.isMicroservicesShape ? (
        <TextField
          id="backend-service-path"
          label="Folder"
          value={form.backendServicePath}
          onChange={form.setBackendServicePath}
          placeholder="backend/"
          hint="Only changes in this folder run its pipeline."
        />
      ) : null}
    </fieldset>
  );
}

function FrontendFields({ form, projectCatalog }: StackProps) {
  return (
    <fieldset className="wizard-pair__service">
      <legend>Frontend</legend>
      <StackSelect
        id="frontend-project-type-select"
        label="Stack"
        value={form.frontendProjectTypeId}
        onChange={form.setFrontendProjectTypeId}
        loading={projectCatalog.loadingProjectOptions}
        types={projectCatalog.frontendProjectTypes}
        emptyOption={{ id: 'nextjs', label: 'Next.js' }}
      />
      <TextField
        id="frontend-service-name"
        label="Service name"
        value={form.frontendServiceName}
        onChange={form.setFrontendServiceName}
        placeholder={repoPrefixedPlaceholder(
          form.repoName,
          'frontend',
          'my-app-frontend',
        )}
      />
      {projectCatalog.isMicroservicesShape ? (
        <TextField
          id="frontend-service-path"
          label="Folder"
          value={form.frontendServicePath}
          onChange={form.setFrontendServicePath}
          placeholder="frontend/"
          hint="Only changes in this folder run its pipeline."
        />
      ) : null}
    </fieldset>
  );
}

export function StackFields({ form, projectCatalog }: StackProps) {
  if (projectCatalog.isMicroservicesShape || projectCatalog.isMultiRepoShape) {
    return (
      <div className="wizard-pair wizard-field--full">
        <BackendFields form={form} projectCatalog={projectCatalog} />
        <FrontendFields form={form} projectCatalog={projectCatalog} />
      </div>
    );
  }
  return (
    <StackSelect
      wide
      id="project-type-select"
      label="Stack"
      value={projectCatalog.selectedProjectTypeId}
      onChange={projectCatalog.setSelectedProjectTypeId}
      loading={projectCatalog.loadingProjectOptions}
      types={projectCatalog.projectTypesForShape}
    />
  );
}
