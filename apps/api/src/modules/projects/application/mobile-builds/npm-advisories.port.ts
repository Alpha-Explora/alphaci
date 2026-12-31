export const NPM_ADVISORIES_PORT = Symbol('NPM_ADVISORIES_PORT');

export interface NpmAdvisoriesPort {
  blockingPackages(
    packages: Readonly<Record<string, string[]>>,
  ): Promise<string[] | null>;
}
