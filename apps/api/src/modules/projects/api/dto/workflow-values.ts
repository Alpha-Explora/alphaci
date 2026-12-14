export const WORKFLOW_SERVICE_NAME = /^[^\p{Cc}\p{Zl}\p{Zp}${}]+$/u;
export const WORKFLOW_SERVICE_NAME_MESSAGE =
  'serviceName may not contain line breaks, "$", "{" or "}"';

export const WORKFLOW_SERVICE_PATH =
  /^(?![/\\]|[A-Za-z]:)(?!.*(?:^|[/\\])\.\.(?:[/\\]|$))[^\p{Cc}\p{Zl}\p{Zp}${}]+$/u;
export const WORKFLOW_SERVICE_PATH_MESSAGE =
  'servicePath must be "." or a relative path inside the repository, without ".." or "$", "{", "}"';

export const WORKFLOW_GIT_REF = /^[A-Za-z0-9][A-Za-z0-9._/-]*$/;

export const WORKFLOW_NODE_VERSION = /^[A-Za-z0-9][A-Za-z0-9.*/_-]*$/;

export const CATALOG_ID = /^[A-Za-z0-9][A-Za-z0-9._-]*$/;
