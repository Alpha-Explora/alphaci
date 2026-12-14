import type { ServiceRuntimeContract } from './deployment-provisioning.js';

/**
 * The project catalog the create-project studio offers.
 *
 * GET /catalog/project-options returns ProjectOptionsResponse, GET
 * /catalog/central-workflow-tags CentralWorkflowTagsResponse, GET
 * /catalog/categories CatalogCategoriesResponse and GET /catalog/templates
 * CatalogTemplatesResponse.
 */

/** A job a workflow can switch on or off. */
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
  /**
   * The container port and health path of the app AlphaCI scaffolds for this
   * type. Absent for a type with no scaffold.
   */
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
  /**
   * Login of the GitHub org every repository must belong to: filters the
   * existing-repo picker and labels repositories outside it as external.
   */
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

/** The application stack a template builds. */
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
  /** Service or site, from the catalog; absent for a template it lacks. */
  kind?: 'frontend' | 'backend';
  /** Toolchain family the stack runs on: 'node' or 'dotnet'. */
  runtime?: string;
  /** Default version of that runtime. */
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
