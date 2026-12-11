/* Public I/O entry for this feature. View-models import it; views may not
 * (dependency-cruiser `views-must-not-fetch`). The barrel next to this
 * folder re-exports the same modules as types only. */
export * from '../detail/data/projects-api';
export * from '../detail/data/project-workspace-api';
export * from '../detail/data/usage-api';
export { projectsRepository } from './projects-repository';
