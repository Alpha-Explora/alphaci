'use client';

import type { ReactNode } from 'react';

import type {
  CreatableEnvProvider,
  DeploymentTarget,
  RenderRuntime,
  UsageLimitItem,
} from '@/features/projects';
import type {
  EnvOwnershipMode,
  ProviderConnection,
} from '@/shared/api/contracts';
import {
  buildSettingsSummary,
  canSaveEnvTarget,
  RENDER_RUNTIME_OPTIONS,
  USAGE_LABELS,
  type HostingDraft,
} from '../model/env-panel-rules';
import { ProviderMark } from './hosting-status';

interface HostingFormProps {
  activeProviderConnectionId: string;
  draft: HostingDraft;
  hosting: { label: string; provider: CreatableEnvProvider };
  matchingConnections: ProviderConnection[];
  onChange: (patch: Partial<HostingDraft>) => void;
  onSaveTarget: () => void;
  ownershipMode: EnvOwnershipMode;
  saving: boolean;
}

export function EnvHostingSection({
  error,
  message,
  resourceUsageItems,
  targets,
  ...form
}: Readonly<
  HostingFormProps & {
    error: string | null;
    message: string | null;
    resourceUsageItems: UsageLimitItem[];
    targets: DeploymentTarget[];
  }
>) {
  return (
    <section className="hosting-setup" aria-label={form.hosting.label}>
      {targets.length === 0 ? (
        <EnvHostingForm {...form} />
      ) : (
        <p className="hosting-quiet" role="status">
          This repository uses {targets[0]?.providerProjectName}.
        </p>
      )}
      {error ? (
        <p className="hosting-setup__error" role="alert">
          {error}
        </p>
      ) : null}
      {message && !error ? (
        <p className="hosting-quiet" role="status">
          {message}
        </p>
      ) : null}
      <EnvUsageList items={resourceUsageItems} />
    </section>
  );
}

function EnvHostingForm(props: Readonly<HostingFormProps>) {
  const { draft, hosting, onChange, ownershipMode, saving } = props;
  const creating = draft.action === 'create';
  const canSave = canSaveEnvTarget({
    saving,
    branchName: draft.branchName,
    targetAction: draft.action,
    projectName: draft.projectName,
    providerProjectId: draft.providerProjectId,
    providerProjectName: draft.providerProjectName,
    ownershipMode,
    activeProviderConnectionId: props.activeProviderConnectionId,
  });
  return (
    <>
      <div className="hosting-setup__provider">
        <ProviderMark provider={hosting.provider} />
        <div>
          <strong>{hosting.label}</strong>
          <span className="hosting-quiet">
            {ownershipMode === 'byo'
              ? 'Your own account'
              : "Your organization's account"}
          </span>
        </div>
      </div>
      <ServiceSourceChoice draft={draft} onChange={onChange} />
      <div className="hosting-setup__fields">
        {ownershipMode === 'byo' ? <EnvConnectionSelect {...props} /> : null}
        {creating ? (
          <FieldLabel label="Service name">
            <input
              value={draft.projectName}
              onChange={(event) =>
                onChange({ projectName: event.target.value })
              }
              autoComplete="off"
            />
          </FieldLabel>
        ) : (
          <ExistingServiceFields draft={draft} onChange={onChange} />
        )}
      </div>
      {creating ? (
        <BuildSettings
          draft={draft}
          onChange={onChange}
          provider={hosting.provider}
        />
      ) : null}
      <button
        className="hosting-btn hosting-btn--primary hosting-setup__submit"
        data-testid="save-target"
        disabled={!canSave}
        type="button"
        onClick={props.onSaveTarget}
      >
        {saveLabel(creating, saving)}
      </button>
    </>
  );
}

function saveLabel(creating: boolean, saving: boolean): string {
  if (saving) return creating ? 'Creating…' : 'Connecting…';
  return creating ? 'Create service' : 'Connect service';
}

type DraftProps = Readonly<Pick<HostingFormProps, 'draft' | 'onChange'>>;

const SERVICE_SOURCES = [
  { value: 'create', label: 'Create a new service' },
  { value: 'register_existing', label: 'Use an existing service' },
] as const;

function ServiceSourceChoice({ draft, onChange }: DraftProps) {
  return (
    <fieldset className="hosting-setup__source">
      <legend className="sr-only">Service</legend>
      {SERVICE_SOURCES.map((source) => (
        <label key={source.value}>
          <input
            type="radio"
            name="hosting-service-source"
            value={source.value}
            checked={draft.action === source.value}
            onChange={() => onChange({ action: source.value })}
          />
          {source.label}
        </label>
      ))}
    </fieldset>
  );
}

function BranchField({ draft, onChange }: DraftProps) {
  return (
    <FieldLabel label="Branch">
      <select
        value={draft.branchName}
        onChange={(event) => onChange({ branchName: event.target.value })}
      >
        <option value="uat">uat</option>
        <option value="main">main</option>
      </select>
    </FieldLabel>
  );
}

function ExistingServiceFields({ draft, onChange }: DraftProps) {
  return (
    <>
      <FieldLabel label="Service ID">
        <input
          value={draft.providerProjectId}
          onChange={(event) =>
            onChange({ providerProjectId: event.target.value })
          }
          autoComplete="off"
        />
      </FieldLabel>
      <FieldLabel label="Service name">
        <input
          value={draft.providerProjectName}
          onChange={(event) =>
            onChange({ providerProjectName: event.target.value })
          }
          autoComplete="off"
        />
      </FieldLabel>
      <BranchField draft={draft} onChange={onChange} />
    </>
  );
}

function BuildSettings({
  draft,
  onChange,
  provider,
}: DraftProps & Readonly<{ provider: CreatableEnvProvider }>) {
  return (
    <details className="hosting-setup__more">
      <summary>
        Build settings
        <span className="hosting-quiet">
          {buildSettingsSummary(draft, provider)}
        </span>
      </summary>
      <div className="hosting-setup__fields">
        <BranchField draft={draft} onChange={onChange} />
        <FieldLabel label="Root directory">
          <input
            value={draft.rootDirectory}
            onChange={(event) =>
              onChange({ rootDirectory: event.target.value })
            }
          />
        </FieldLabel>
        <FieldLabel label="Build command">
          <input
            value={draft.buildCommand}
            onChange={(event) => onChange({ buildCommand: event.target.value })}
          />
        </FieldLabel>
        {provider === 'render' ? (
          <RenderFields draft={draft} onChange={onChange} />
        ) : null}
      </div>
    </details>
  );
}

function RenderFields({ draft, onChange }: DraftProps) {
  return (
    <>
      <FieldLabel label="Start command">
        <input
          value={draft.startCommand}
          onChange={(event) => onChange({ startCommand: event.target.value })}
        />
      </FieldLabel>
      <FieldLabel label="Deploy method">
        <select
          value={draft.renderRuntime}
          onChange={(event) =>
            onChange({ renderRuntime: event.target.value as RenderRuntime })
          }
        >
          {RENDER_RUNTIME_OPTIONS.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      </FieldLabel>
    </>
  );
}

function EnvConnectionSelect({
  activeProviderConnectionId,
  hosting,
  matchingConnections,
  onChange,
}: Readonly<HostingFormProps>) {
  return (
    <FieldLabel label="Provider connection">
      <select
        value={activeProviderConnectionId}
        onChange={(event) =>
          onChange({ providerConnectionId: event.target.value })
        }
        disabled={!matchingConnections.length}
      >
        {matchingConnections.length ? (
          matchingConnections.map((connection) => (
            <option key={connection.id} value={connection.id}>
              {connection.label} - {connection.tokenLastFour}
            </option>
          ))
        ) : (
          <option value="">No saved {hosting.provider} connection</option>
        )}
      </select>
    </FieldLabel>
  );
}

function FieldLabel({
  label,
  children,
}: Readonly<{ label: string; children: ReactNode }>) {
  return (
    <label className="hosting-setup__field">
      <span>{label}</span>
      {children}
    </label>
  );
}

function EnvUsageList({ items }: Readonly<{ items: UsageLimitItem[] }>) {
  if (!items.length) return null;
  return (
    <div className="env-metadata-list" aria-label="Resource usage">
      {items.map((item) => (
        <div key={item.code} className="env-metadata-row provisioned">
          <span>
            {USAGE_LABELS[item.code] ?? item.code.replaceAll('_', ' ')}
          </span>
          <span>
            {item.current} / {item.limit}
          </span>
        </div>
      ))}
    </div>
  );
}
