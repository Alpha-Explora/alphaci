/* Public I/O entry for this feature. View-models import it; views may not
 * (dependency-cruiser `views-must-not-fetch`). The barrel next to this
 * folder re-exports the same modules as types only. */
export {
  authErrorStatus,
  completeOnboarding,
  createGitHubLoginUrl,
  devQuickLogin,
  deleteAccount,
  getCurrentSession,
  getPendingAccount,
  isAuthApiError,
  restoreAccount,
  signOut,
  startFreshAccount,
  warmupBackend,
} from './auth-repository';
