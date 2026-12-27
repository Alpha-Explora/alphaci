'use client';

import { useEffect, useMemo } from 'react';

import type {
  DeploymentProvisioningRequest,
  DeploymentProvisioningTargetRequest,
  EnvOwnershipMode,
  ProviderConnection,
} from '@/shared/api/contracts';
import { fallbackTarget } from '../model/deployment-provisioning-rules';
import { useProviderConnections } from '../view-models/use-provider-connections';
import { DeploymentTargetCard } from './deployment-target-card';

interface DeploymentProvisioningSetupProps {
  repoShape: string;
  selectedProjectKind?: 'frontend' | 'backend';
  ownershipMode?: EnvOwnershipMode;
  value: DeploymentProvisioningRequest;
  onChange: (value: DeploymentProvisioningRequest) => void;
}

function useByoConnectionDefaults(input: {
  targets: DeploymentProvisioningTargetRequest[];
  value: DeploymentProvisioningRequest;
  onChange: (value: DeploymentProvisioningRequest) => void;
}) {
  const { targets, value, onChange } = input;
  const needsProviderConnections = targets.some(
    (target) => target.ownershipMode === 'byo',
  );
  const { connections, loading } = useProviderConnections(
    needsProviderConnections,
  );
  const activeConnections = useMemo(
    () => connections.filter((connection) => connection.status === 'active'),
    [connections],
  );

  useEffect(() => {
    if (!needsProviderConnections || loading) return;
    let changed = false;
    const nextTargets = targets.map((target) => {
      const nextId = defaultConnectionId(target, activeConnections);
      if (nextId === target.providerConnectionId) return target;
      changed = true;
      return { ...target, providerConnectionId: nextId };
    });
    if (changed) onChange({ ...value, targets: nextTargets });
  }, [
    activeConnections,
    loading,
    needsProviderConnections,
    onChange,
    targets,
    value,
  ]);

  return { activeConnections, loading };
}

function defaultConnectionId(
  target: DeploymentProvisioningTargetRequest,
  connections: ProviderConnection[],
): string | undefined {
  if (target.ownershipMode !== 'byo') return target.providerConnectionId;
  const matching = connections.filter(
    (connection) => connection.provider === target.provider,
  );
  if (
    matching.some((connection) => connection.id === target.providerConnectionId)
  ) {
    return target.providerConnectionId;
  }
  return matching[0]?.id;
}

export function DeploymentProvisioningSetup({
  repoShape,
  selectedProjectKind,
  ownershipMode = 'flowci_managed',
  value,
  onChange,
}: Readonly<DeploymentProvisioningSetupProps>) {
  const targets = useMemo(
    () =>
      value.targets.length > 0
        ? value.targets
        : [fallbackTarget(selectedProjectKind, ownershipMode)],
    [ownershipMode, selectedProjectKind, value.targets],
  );
  const connections = useByoConnectionDefaults({ targets, value, onChange });

  return (
    <div className="wizard-targets" data-testid="setup-hosted-targets">
      {targets.map((target, targetIndex) => (
        <DeploymentTargetCard
          key={`${target.slot}-${targetIndex}`}
          onChange={onChange}
          providerConnections={connections.activeConnections}
          providerConnectionsLoading={connections.loading}
          repoShape={repoShape}
          target={target}
          targetIndex={targetIndex}
          value={value}
        />
      ))}
    </div>
  );
}
