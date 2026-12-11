import type { TemplateStack } from './catalog.js';

/**
 * Generated workflows and a project's workflow settings.
 *
 * POST /workflows/generate returns GenerateWorkflowResponse and GET
 * /workflows/history WorkflowHistoryResponse. GET
 * /projects/:id/workflow-settings returns WorkflowSettingsResponse, POST
 * .../workflow-settings/preview WorkflowSettingsPreviewResponse and POST
 * .../workflow-settings/pr WorkflowUpdatePullRequestResponse. The file and
 * history shapes appear in the project responses too.
 */

/** The pipeline stage a generated workflow file runs. */
export type WorkflowStage =
  'access' | 'quality' | 'package' | 'verify' | 'guard' | 'promote';

export interface WorkflowFileMetadata {
  stage: WorkflowStage;
  name: string;
  path: string;
  gated: boolean;
}

/** A generated workflow file with its YAML. */
export interface WorkflowFile extends WorkflowFileMetadata {
  yaml: string;
}

/** One workflow ALPHACI generated for a project, as recorded. */
export interface WorkflowHistoryEntry {
  id: string;
  createdAt: string;
  templateId: string;
  templateName: string;
  stack: string;
  serviceName: string;
  outputFileName: string;
  sourceWorkflowFile: string;
  sourcePropertiesFile: string;
  lineCount: number;
  yaml: string;
}

/** The caller's generated workflows, newest first. */
export interface WorkflowHistoryResponse {
  items: WorkflowHistoryEntry[];
}

export interface GenerateWorkflowResponse {
  /** The access workflow's YAML. */
  yaml: string;
  metadata: {
    templateId: string;
    templateName: string;
    stack: TemplateStack;
    generatedAt: string;
    sha256: string;
    byteSize: number;
    lineCount: number;
    substitutionsApplied: string[];
    enhancementsApplied: string[];
    sourcePropertiesFile: string;
    sourceWorkflowFile: string;
    outputFileName: string;
    workflowFiles: WorkflowFileMetadata[];
  };
  /** Every generated file, with its YAML. */
  workflowFiles: WorkflowFile[];
}

export interface WorkflowSettings {
  projectId: string;
  templateId: string;
  projectTypeId: string | null;
  workflowRecipeId: string | null;
  serviceName: string;
  servicePath: string;
  nodeVersion: string;
  packageManager: 'npm';
  coverageThreshold: number;
  centralWorkflowRef: string;
  checks: {
    lint: boolean;
    unit: boolean;
    build: boolean;
    security: boolean;
  };
}

export interface WorkflowSettingsResponse {
  enabled: boolean;
  source: 'stored' | 'project_options';
  settings: WorkflowSettings;
}

export interface WorkflowSettingsPreviewRequest {
  templateId?: string;
  projectTypeId?: string | null;
  workflowRecipeId?: string | null;
  serviceName?: string;
  servicePath?: string;
  nodeVersion?: string;
  packageManager?: 'npm';
  coverageThreshold?: number;
  centralWorkflowRef?: string;
  checks?: Partial<WorkflowSettings['checks']>;
}

export interface WorkflowSettingsPreviewResponse {
  settings: WorkflowSettings;
  workflowFiles: WorkflowFile[];
  diffSummary: Array<{
    path: string;
    status: 'new' | 'changed' | 'unchanged';
  }>;
  validationWarnings: Array<{
    field: string;
    message: string;
  }>;
}

export type WorkflowUpdateRequestStatus = 'created' | 'failed';

/** A stored request to update a project's workflows through a pull request. */
export interface WorkflowUpdateRequestRecord {
  id: string;
  projectId: string;
  requestedBy: string | null;
  branchName: string;
  baseBranch: string;
  pullRequestNumber: number;
  pullRequestUrl: string;
  status: WorkflowUpdateRequestStatus;
  settings: Record<string, unknown>;
  workflowFiles: Array<Record<string, unknown>>;
  createdAt: string;
  updatedAt: string;
}

export interface WorkflowUpdatePullRequestResponse {
  projectId: string;
  repoFullName: string;
  branchName: string;
  workflowPath: string;
  workflowFiles: WorkflowFileMetadata[];
  pullRequestNumber: number;
  pullRequestUrl: string;
  status: 'created';
  /** The stored request, or null when recording it failed. */
  request: WorkflowUpdateRequestRecord | null;
}

/** Opt-in changes to the generated pipeline. */
export type WorkflowEnhancement =
  | 'strictProductionApproval'
  | 'enableUatApproval'
  | 'disablePlaywright'
  | 'disableK6';

/** Body of POST /workflows/generate. */
export interface GenerateWorkflowRequest {
  templateId: string;
  /** 2 to 80 characters. */
  serviceName: string;
  servicePath?: string;
  /** Two digits, e.g. `24`. */
  nodeVersion?: string;
  /** 0 to 100. */
  coverageThreshold?: number;
  /** A provider plugin id. */
  deploymentProvider?: string;
  enhancements?: WorkflowEnhancement[];
}
