'use client';

import { useProjectDomainsViewModel } from '../view-models/use-project-domains-view-model';
import { ProjectDomainsView } from './project-domains-view';

export function ProjectDomainsPanel({
  projectId,
  enabled,
  canManage,
  targets,
  collapseAddForm,
  showReadOnlyNote,
}: Readonly<{
  projectId: string;
  canManage: boolean;
  enabled: boolean;
  targets: Array<{ id: string; label: string }>;
  collapseAddForm?: boolean;
  showReadOnlyNote?: boolean;
}>) {
  const {
    domains,
    status,
    error,
    busyDomainId,
    isAdding,
    addDomain,
    verifyDomain,
    removeDomain,
  } = useProjectDomainsViewModel({ projectId, enabled });

  return (
    <ProjectDomainsView
      busyDomainId={busyDomainId}
      canManage={canManage}
      domains={domains}
      error={error}
      isAdding={isAdding}
      onAdd={addDomain}
      onRemove={(id) => void removeDomain(id)}
      onVerify={(id) => void verifyDomain(id)}
      status={status}
      targets={targets}
      collapseAddForm={collapseAddForm}
      showReadOnlyNote={showReadOnlyNote}
    />
  );
}
