'use client';

import type {
  DeploymentProvisioningRequest,
  DeploymentProvisioningTargetRequest,
  EnvLane,
  ProviderConnection,
} from '@/shared/api/contracts';
import {
  blankVariableRow,
  defaultProjectPlaceholder,
  isBlankRow,
  providerLabel,
  targetFieldAriaLabel,
  targetKindLabel,
  targetAccessNote,
  targetNameLabel,
  targetSummary,
  targetVarAriaLabel,
  updateTargetAt,
  variableLaneLabel,
  variableLanes,
  variableRows,
  withVariableRows,
  type VariableRow,
} from '../model/deployment-provisioning-rules';

interface DeploymentTargetCardProps {
  onChange: (value: DeploymentProvisioningRequest) => void;
  providerConnections: ProviderConnection[];
  providerConnectionsLoading: boolean;
  repoShape: string;
  target: DeploymentProvisioningTargetRequest;
  targetIndex: number;
  value: DeploymentProvisioningRequest;
}

interface TargetEditProps {
  onChange: (value: DeploymentProvisioningRequest) => void;
  target: DeploymentProvisioningTargetRequest;
  targetIndex: number;
  value: DeploymentProvisioningRequest;
}

export function DeploymentTargetCard({
  onChange,
  providerConnections,
  providerConnectionsLoading,
  repoShape,
  target,
  targetIndex,
  value,
}: Readonly<DeploymentTargetCardProps>) {
  const edit = { onChange, target, targetIndex, value };
  return (
    <section className="wizard-target" aria-label={targetKindLabel(target)}>
      <DeploymentTargetHeader target={target} />
      <div className="wizard-target__grid">
        {target.ownershipMode === 'byo' ? (
          <ProviderConnectionField
            {...edit}
            connections={providerConnections.filter(
              (connection) => connection.provider === target.provider,
            )}
            loading={providerConnectionsLoading}
          />
        ) : null}
        <NameField {...edit} repoShape={repoShape} />
        {target.provider === 'render' ? (
          <RenderPlacementFields {...edit} />
        ) : null}
      </div>
      <TargetVariables {...edit} />
    </section>
  );
}

function DeploymentTargetHeader({
  target,
}: Readonly<{ target: DeploymentProvisioningTargetRequest }>) {
  const note = targetAccessNote(target);
  return (
    <div className="wizard-target__header">
      <span className="wizard-target__mark" aria-hidden="true">
        {target.provider === 'vercel' ? '▲' : 'R'}
      </span>
      <div className="wizard-target__heading">
        <h4>{targetKindLabel(target)}</h4>
        <p className="wizard-field__hint">
          {targetSummary(target)}
          {note ? `. ${note}` : null}
        </p>
      </div>
    </div>
  );
}

function ProviderConnectionField({
  connections,
  loading,
  onChange,
  target,
  targetIndex,
  value,
}: Readonly<
  TargetEditProps & { connections: ProviderConnection[]; loading: boolean }
>) {
  const selected = target.providerConnectionId ?? connections[0]?.id ?? '';
  return (
    <label className="wizard-field wizard-field--full">
      <span className="wizard-field__label">Provider connection</span>
      <select
        aria-label={targetFieldAriaLabel('Provider connection', targetIndex)}
        value={selected}
        disabled={loading || connections.length === 0}
        onChange={(event) =>
          onChange(
            updateTargetAt(value, targetIndex, {
              providerConnectionId: event.target.value,
            }),
          )
        }
      >
        {connections.length ? (
          connections.map((connection) => (
            <option key={connection.id} value={connection.id}>
              {connection.label} - {connection.tokenLastFour}
            </option>
          ))
        ) : (
          <option value="">No saved {target.provider} connection</option>
        )}
      </select>
    </label>
  );
}

function NameField({
  onChange,
  repoShape,
  target,
  targetIndex,
  value,
}: Readonly<TargetEditProps & { repoShape: string }>) {
  return (
    <label className="wizard-field wizard-field--full">
      <span className="wizard-field__label">{targetNameLabel(target)}</span>
      <input
        aria-label={targetFieldAriaLabel('Provider project name', targetIndex)}
        value={target.projectName ?? ''}
        onChange={(event) =>
          onChange(
            updateTargetAt(value, targetIndex, {
              projectName: event.target.value,
            }),
          )
        }
        placeholder={defaultProjectPlaceholder(repoShape, target)}
        autoComplete="off"
      />
    </label>
  );
}

function RenderPlacementFields({
  onChange,
  target,
  targetIndex,
  value,
}: Readonly<TargetEditProps>) {
  return (
    <label className="wizard-field">
      <span className="wizard-field__label">Region</span>
      <input
        aria-label={targetFieldAriaLabel('Render region', targetIndex)}
        value={target.renderRegion ?? 'singapore'}
        onChange={(event) =>
          onChange(
            updateTargetAt(value, targetIndex, {
              renderRegion: event.target.value,
            }),
          )
        }
        autoComplete="off"
      />
    </label>
  );
}

function TargetVariables({
  onChange,
  target,
  targetIndex,
  value,
}: Readonly<TargetEditProps>) {
  const rows = variableRows(target);
  const lanes = variableLanes(target);
  const setRows = (next: VariableRow[]) =>
    onChange(
      updateTargetAt(value, targetIndex, withVariableRows(target, next)),
    );
  return (
    <div className="wizard-target__variables">
      <div className="wizard-target__variables-title">
        <strong>Variables</strong>
        <p className="wizard-field__hint">
          Sent to {providerLabel(target.provider)} once. AlphaCI never stores
          the values. Leave a value empty to add it later in Hosting.
        </p>
      </div>
      {rows.map((row, rowIndex) => (
        <TargetVarRow
          key={`${target.slot}-${targetIndex}-${rowIndex}`}
          lanes={lanes}
          onChange={(next) =>
            setRows(
              rows.map((item, index) => (index === rowIndex ? next : item)),
            )
          }
          onRemove={
            rows.length === 1 && isBlankRow(row)
              ? null
              : () => setRows(rows.filter((_, index) => index !== rowIndex))
          }
          row={row}
          rowIndex={rowIndex}
          target={target}
          targetIndex={targetIndex}
        />
      ))}
      <div>
        <button
          type="button"
          className="ghost-button wizard-target__add"
          onClick={() => setRows([...rows, blankVariableRow()])}
        >
          Add variable
        </button>
      </div>
    </div>
  );
}

function TargetVarRow({
  lanes,
  onChange,
  onRemove,
  row,
  rowIndex,
  target,
  targetIndex,
}: Readonly<{
  lanes: readonly EnvLane[];
  onChange: (next: VariableRow) => void;
  onRemove: (() => void) | null;
  row: VariableRow;
  rowIndex: number;
  target: DeploymentProvisioningTargetRequest;
  targetIndex: number;
}>) {
  const label = (base: string) =>
    targetVarAriaLabel(base, targetIndex, rowIndex);
  return (
    <div className="env-var-row wizard-target__var" data-lanes={lanes.length}>
      <label>
        <span>Key</span>
        <input
          aria-label={label('Variable key')}
          value={row.key}
          onChange={(event) =>
            onChange({ ...row, key: event.target.value.toUpperCase() })
          }
          placeholder="DATABASE_URL"
          autoComplete="off"
        />
      </label>
      {lanes.map((lane) => (
        <label key={lane}>
          <span>{variableLaneLabel(lane, target)} value</span>
          <input
            aria-label={label(`${variableLaneLabel(lane, target)} value`)}
            type="password"
            autoComplete="off"
            value={row.values[lane]}
            onChange={(event) =>
              onChange({
                ...row,
                values: { ...row.values, [lane]: event.target.value },
              })
            }
          />
        </label>
      ))}
      <button
        type="button"
        className="env-var-row__remove env-var-remove"
        aria-label={label('Remove variable')}
        disabled={onRemove === null}
        onClick={() => onRemove?.()}
      >
        <svg
          width="11"
          height="11"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.5"
          strokeLinecap="round"
          aria-hidden="true"
        >
          <line x1="18" y1="6" x2="6" y2="18" />
          <line x1="6" y1="6" x2="18" y2="18" />
        </svg>
      </button>
    </div>
  );
}
