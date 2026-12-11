import type { ServiceRuntimeContract } from './deployment-provisioning.js';

export type ProjectOptionKey =
  'lint' | 'unit' | 'build' | 'coverage' | 'security' | 'docker' | 'e2e';

export type ProjectOptionSet = Partial<Record<ProjectOptionKey, boolean>>;

export interface RepoShapeOption {
  id: string;
  label: string;
  enabled: boolean;
  description?: string;
}

export interface ProjectTypeOption {
  id: string;
  label: string;
  kind?: 'frontend' | 'backend';
  runtime?: string;
  language: string;
  framework: string;
  starterPath?: string;
  repoShapes: string[];
  reservedRepoShapes?: string[];
  defaultRecipe: string;
  allowedRecipes: string[];
  defaultOptions: ProjectOptionSet;
  serviceRuntime?: ServiceRuntimeContract;
}

export interface WorkflowRecipeOption {
  id: string;
  label: string;
  description?: string;
  supportedProjectTypes: string[];
  templateByProjectType: Record<string, string>;
  workflowRefByProjectType?: Record<string, string>;
  mandatoryJobs?: string[];
  supportedOptions: ProjectOptionSet;
  optionJobs: Partial<Record<ProjectOptionKey, string>>;
}

export interface NodeVersionOption {
  value: string;
  label: string;
}

export interface ProjectOptionsResponse {
  repoShapes: RepoShapeOption[];
  projectTypes: ProjectTypeOption[];
  recipes: WorkflowRecipeOption[];
  nodeVersions: NodeVersionOption[];
  enforcedOrg: string;
}

export interface CentralWorkflowTagsResponse {
  tags: string[];
  defaultRef: string;
}

export interface CategorySummary {
  name: string;
  count: number;
}

export type TemplateStack =
  'nextjs' | 'react' | 'react-native' | 'expo' | 'nestjs' | 'nodejs' | 'dotnet';

export interface CatalogTemplate {
  id: string;
  name: string;
  description: string;
  iconName: string;
  categories: string[];
  filePatterns: string[];
  stack: TemplateStack;
  kind?: 'frontend' | 'backend';
  runtime?: string;
  runtimeVersion?: string;
  propertiesPath: string;
  workflowPath: string;
}

export interface CatalogTemplatesResponse {
  templates: CatalogTemplate[];
}

export interface CatalogCategoriesResponse {
  categories: CategorySummary[];
}
