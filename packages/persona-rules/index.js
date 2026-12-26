'use strict';

const PIPELINE_BRANCHES = Object.freeze(['dev', 'uat', 'main']);
const WORKING_BRANCH = 'dev';
const QA_BRANCH = 'uat';
const PRODUCTION_BRANCH = 'main';

const PROJECT_MANAGEMENT_ROLES = ['admin', 'lead'];
const PROJECT_CREATOR_ROLES = ['admin', 'lead'];
const REPOSITORY_CREATOR_ROLES = ['admin', 'member'];
const REPOSITORY_IMPORTER_ROLES = ['admin', 'lead', 'member'];
const HOSTING_CONFIG_ROLES = ['admin', 'member'];
const PULL_REQUEST_ROLES = ['admin', 'lead', 'member'];

/** @param {readonly string[]} list @param {string | null | undefined} role */
function named(list, role) {
  return role != null && list.includes(role);
}

function isPipelineBranch(name) {
  return PIPELINE_BRANCHES.includes(name);
}

function canManageProjectLifecycle(role) {
  return named(PROJECT_MANAGEMENT_ROLES, role);
}

function canManageEnvVars(role) {
  return named(HOSTING_CONFIG_ROLES, role);
}

function canManageHosting(role) {
  return named(HOSTING_CONFIG_ROLES, role);
}

function canManageRequirements(role) {
  return named(PROJECT_CREATOR_ROLES, role);
}

function canCreateProjectFolder(role) {
  return named(PROJECT_CREATOR_ROLES, role);
}

function canCreateRepository(role) {
  return named(REPOSITORY_CREATOR_ROLES, role);
}

function repositoryCreateRequiresProject(role) {
  return canCreateRepository(role) && role !== 'admin';
}

function canImportRepository(role) {
  return named(REPOSITORY_IMPORTER_ROLES, role);
}

function repositoryImportRequiresProject(role) {
  return canImportRepository(role) && !canCreateProjectFolder(role);
}

function isPullRequestRole(role) {
  return named(PULL_REQUEST_ROLES, role);
}

function isAllowedPullRequestRoute(role, head, base) {
  if (!isPullRequestRole(role)) return false;
  if (base === PRODUCTION_BRANCH) return false;
  if (role !== 'member') return true;
  if (head === '' || head === base) return false;
  if (base === WORKING_BRANCH) return !isPipelineBranch(head);
  return base === QA_BRANCH && head === WORKING_BRANCH;
}

const SPECIAL_ACCESS = Object.freeze(['qa_release', 'deployment_override']);

const OVERRIDE_REASON_MIN_LENGTH = 15;

function parseSpecialAccess(raw) {
  if (!Array.isArray(raw)) return [];
  return SPECIAL_ACCESS.filter((value) => raw.includes(value));
}

function actingQaRole(role, special) {
  if (role == null) return undefined;
  return role === 'member' && (special ?? []).includes('qa_release')
    ? 'qa'
    : role;
}

function canOverrideDeployment(role, special) {
  return role === 'admin' || (special ?? []).includes('deployment_override');
}

module.exports = Object.freeze({
  PIPELINE_BRANCHES,
  WORKING_BRANCH,
  QA_BRANCH,
  PRODUCTION_BRANCH,
  isPipelineBranch,
  canManageProjectLifecycle,
  canManageEnvVars,
  canManageHosting,
  canManageRequirements,
  canCreateProjectFolder,
  canCreateRepository,
  repositoryCreateRequiresProject,
  canImportRepository,
  repositoryImportRequiresProject,
  isPullRequestRole,
  isAllowedPullRequestRoute,
  SPECIAL_ACCESS,
  OVERRIDE_REASON_MIN_LENGTH,
  parseSpecialAccess,
  actingQaRole,
  canOverrideDeployment,
});
