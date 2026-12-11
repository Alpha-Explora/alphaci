'use client';

import {
  hostedTargetSeeds,
  hostingCreateFields,
  onpremSlotRuntimes,
  renderVariablesBlockingFor,
  wizardShape,
  type HostingCreateFields,
} from '../model/hosting-choice-rules';
import type { OnpremHosting } from '../model/onprem-hosting-rules';
import type { CreateProjectFormState } from './use-create-project-form';
import { useDeploymentProvisioningForm } from './use-deployment-provisioning-form';
import { useHostingChoice } from './use-hosting-choice';
import type { ProjectOptionsCatalogState } from './use-project-options-catalog';

export function useWizardHosting(input: {
  createForm: CreateProjectFormState;
  envProvisioningEnabled: boolean;
  onpremHosting: OnpremHosting;
  projectCatalog: ProjectOptionsCatalogState;
}) {
  const { createForm, envProvisioningEnabled, onpremHosting, projectCatalog } =
    input;
  const { layout, isDualShape, selectedProjectKind } =
    wizardShape(projectCatalog);
  const deploymentProvisioning = useDeploymentProvisioningForm(
    projectCatalog.selectedRepoShapeId,
    {
      seeds: hostedTargetSeeds({
        isDualShape,
        repoName: createForm.repoName,
        backendServiceName: createForm.backendServiceName,
        frontendServiceName: createForm.frontendServiceName,
        selectedProjectKind,
      }),
    },
  );
  const hosting = useHostingChoice({
    onprem: onpremHosting,
    layout,
    selectedProjectKind,
    onpremRuntimes: onpremSlotRuntimes({
      layout,
      selectedProjectType: projectCatalog.selectedProjectType,
      projectTypes: projectCatalog.projectTypesForShape,
      backendProjectTypeId: createForm.backendProjectTypeId,
      frontendProjectTypeId: createForm.frontendProjectTypeId,
    }),
  });

  function createFields(): HostingCreateFields {
    return hostingCreateFields({
      choice: hosting.choice,
      hostedProvisioning: envProvisioningEnabled
        ? deploymentProvisioning.hostedPayload
        : undefined,
      environments: createForm.environments,
      onpremSlots: hosting.onpremSlots,
      onpremRuntimes: hosting.onpremRuntimes,
    });
  }

  return {
    deploymentProvisioning,
    hosting,
    renderVariablesMissing: renderVariablesBlockingFor({
      choice: hosting.choice,
      provisioningOffered: envProvisioningEnabled,
      missing: deploymentProvisioning.hostedRenderVariablesMissing,
    }),
    createFields,
  };
}
