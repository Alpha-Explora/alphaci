export interface DeploymentProviderCatalogEntry {
  id: string;
  label: string;
  enabled: boolean;
  envProvisioning: boolean;
  previewDeployments: boolean;
  logs: boolean;
}

export interface DeploymentProviderCatalogPort {
  list(): readonly DeploymentProviderCatalogEntry[];
}

export const DEPLOYMENT_PROVIDER_CATALOG = Symbol(
  'DEPLOYMENT_PROVIDER_CATALOG',
);
