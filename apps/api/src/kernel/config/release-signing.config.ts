export const RELEASE_SIGNING_KMS_KEY_VERSION_ENV =
  'ALPHACI_RELEASE_KMS_KEY_VERSION';
export const RELEASE_SIGNER_WORKLOAD_IDENTITY_PROVIDER_ENV =
  'ALPHACI_RELEASE_SIGNER_WORKLOAD_IDENTITY_PROVIDER';
export const RELEASE_SIGNER_SERVICE_ACCOUNT_ENV =
  'ALPHACI_RELEASE_SIGNER_SERVICE_ACCOUNT';
export const RELEASE_SIGNING_LAB_KEY_PATH_ENV = 'ONPREM_LAB_SIGNING_KEY_PATH';
export const RELEASE_TRUST_KEYS_ENV = 'ALPHACI_RELEASE_TRUST_KEYS_JSON';
export const RELEASE_SIGNER_MODE_ENV = 'ALPHACI_RELEASE_SIGNER';
export const RELEASE_SIGNING_KEY_FILE_ENV = 'ALPHACI_RELEASE_SIGNING_KEY_FILE';

const KMS_KEY_VERSION_NAME =
  /^projects\/[^/\s]+\/locations\/[^/\s]+\/keyRings\/[^/\s]+\/cryptoKeys\/[^/\s]+\/cryptoKeyVersions\/\d+$/;
const WORKLOAD_IDENTITY_PROVIDER_NAME =
  /^projects\/\d+\/locations\/global\/workloadIdentityPools\/[^/\s]+\/providers\/[^/\s]+$/;
const SERVICE_ACCOUNT_EMAIL = /^[^@\s/]+@[^@\s/]+\.iam\.gserviceaccount\.com$/;

export interface ReleaseSigner {
  workloadIdentityProvider: string;
  serviceAccount: string;
}

export type ReleaseSigningSource =
  | { kind: 'kms'; keyVersion: string; signer: ReleaseSigner }
  | { kind: 'lab'; keyPath: string }
  | { kind: 'invalid'; problem: string }
  | { kind: 'none' };

export function resolveReleaseSigningSource(
  read: (key: string) => string | undefined,
): ReleaseSigningSource {
  const keyVersion = nonBlank(read(RELEASE_SIGNING_KMS_KEY_VERSION_ENV));
  const signerSet =
    nonBlank(read(RELEASE_SIGNER_WORKLOAD_IDENTITY_PROVIDER_ENV)) !== null ||
    nonBlank(read(RELEASE_SIGNER_SERVICE_ACCOUNT_ENV)) !== null;
  if (keyVersion === null && signerSet) {
    return {
      kind: 'invalid',
      problem: `${RELEASE_SIGNING_KMS_KEY_VERSION_ENV} must be set when the Cloud KMS signer is configured.`,
    };
  }
  if (keyVersion !== null) {
    if (!KMS_KEY_VERSION_NAME.test(keyVersion)) {
      return {
        kind: 'invalid',
        problem: `${RELEASE_SIGNING_KMS_KEY_VERSION_ENV} must be a full Cloud KMS key version name ending in /cryptoKeyVersions/<number>.`,
      };
    }
    const signer = resolveReleaseSigner(read);
    if ('problem' in signer)
      return { kind: 'invalid', problem: signer.problem };
    return { kind: 'kms', keyVersion, signer: signer.signer };
  }
  const keyPath = nonBlank(read(RELEASE_SIGNING_LAB_KEY_PATH_ENV));
  return keyPath !== null ? { kind: 'lab', keyPath } : { kind: 'none' };
}

export function releaseSignerFor(
  read: (key: string) => string | undefined,
): ReleaseSigner | undefined {
  const source = resolveReleaseSigningSource(read);
  return source.kind === 'kms' ? source.signer : undefined;
}

function resolveReleaseSigner(
  read: (key: string) => string | undefined,
): { signer: ReleaseSigner } | { problem: string } {
  const provider = nonBlank(
    read(RELEASE_SIGNER_WORKLOAD_IDENTITY_PROVIDER_ENV),
  );
  const serviceAccount = nonBlank(read(RELEASE_SIGNER_SERVICE_ACCOUNT_ENV));
  if (provider === null || serviceAccount === null) {
    const missing = [
      provider === null && RELEASE_SIGNER_WORKLOAD_IDENTITY_PROVIDER_ENV,
      serviceAccount === null && RELEASE_SIGNER_SERVICE_ACCOUNT_ENV,
    ].filter(Boolean);
    return {
      problem: `${missing.join(' and ')} must be set for Cloud KMS signing.`,
    };
  }
  if (!WORKLOAD_IDENTITY_PROVIDER_NAME.test(provider)) {
    return {
      problem: `${RELEASE_SIGNER_WORKLOAD_IDENTITY_PROVIDER_ENV} must be a full Workload Identity provider name (projects/<number>/locations/global/workloadIdentityPools/<pool>/providers/<provider>).`,
    };
  }
  if (!SERVICE_ACCOUNT_EMAIL.test(serviceAccount)) {
    return {
      problem: `${RELEASE_SIGNER_SERVICE_ACCOUNT_ENV} must be a service account email ending in .iam.gserviceaccount.com.`,
    };
  }
  return {
    signer: { workloadIdentityProvider: provider, serviceAccount },
  };
}

export type ServerSigning =
  | { mode: 'runner' }
  | { mode: 'file'; keyPath: string }
  | { mode: 'invalid'; problem: string };

export function resolveServerSigning(
  read: (key: string) => string | undefined,
): ServerSigning {
  const mode = nonBlank(read(RELEASE_SIGNER_MODE_ENV));
  if (mode === null || mode === 'runner') return { mode: 'runner' };
  if (mode !== 'file') {
    return {
      mode: 'invalid',
      problem: `${RELEASE_SIGNER_MODE_ENV} must be runner or file.`,
    };
  }
  const keyPath = nonBlank(read(RELEASE_SIGNING_KEY_FILE_ENV));
  if (keyPath === null) {
    return {
      mode: 'invalid',
      problem: `${RELEASE_SIGNING_KEY_FILE_ENV} must name the P-256 private key file when ${RELEASE_SIGNER_MODE_ENV}=file.`,
    };
  }
  const kmsSet =
    nonBlank(read(RELEASE_SIGNING_KMS_KEY_VERSION_ENV)) !== null ||
    nonBlank(read(RELEASE_SIGNER_WORKLOAD_IDENTITY_PROVIDER_ENV)) !== null ||
    nonBlank(read(RELEASE_SIGNER_SERVICE_ACCOUNT_ENV)) !== null;
  if (kmsSet) {
    return {
      mode: 'invalid',
      problem: `${RELEASE_SIGNER_MODE_ENV}=file cannot be combined with Cloud KMS settings. Remove ${RELEASE_SIGNING_KMS_KEY_VERSION_ENV} and its signer settings.`,
    };
  }
  return { mode: 'file', keyPath };
}

export function serverSignsReleases(
  read: (key: string) => string | undefined,
): boolean {
  return nonBlank(read(RELEASE_SIGNER_MODE_ENV)) === 'file';
}

function nonBlank(value: string | undefined): string | null {
  const trimmed = value?.trim();
  return trimmed ? trimmed : null;
}
