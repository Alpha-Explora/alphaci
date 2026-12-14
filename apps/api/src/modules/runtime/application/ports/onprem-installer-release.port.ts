import type { InstallerRelease } from '../onprem/onprem-host.contracts';

export const ONPREM_INSTALLER_RELEASE = Symbol('OnpremInstallerRelease');

export interface OnpremInstallerReleaseLookup {
  repo: string;
  version: string;
  pinnedSha256?: string | undefined;
  token?: string | undefined;
}

export interface OnpremInstallerReleasePort {
  resolve(
    lookup: OnpremInstallerReleaseLookup,
  ): Promise<InstallerRelease | undefined>;
}
