/* Domain barrel — workflow data operations and pure formatting only.
 *
 * The route-facing studio is exported from `workflows/studio`; this barrel is
 * intentionally free of views so repositories and other features can consume
 * workflow operations without creating a UI cycle.
 */
export type * from './studio/data/catalog-api';
export type * from './studio/data/env-provisioning-api';
export type * from './studio/data/existing-repos-api';
export type * from './studio/data/github-api';
export type * from './studio/data/workflows-api';
/* The Projects page with the New Project dialog open (a Product owner's or
 * admin's "Create project" from anywhere else in the app). */
export {
  newProjectHref,
  teamProjectsHref,
} from './studio/model/current-projects-rules';
export {
  cleanUserMessage,
  formatApiError,
  formatDate,
  formatQuotaStatus,
  toSlug,
} from './studio/model/workflow-studio-rules';
