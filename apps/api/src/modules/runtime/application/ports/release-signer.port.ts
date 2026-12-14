export const RELEASE_SIGNER = Symbol('ReleaseSigner');

export interface ReleaseSignerIdentity {
  keyId: string;
  publicKeyPem: string;
}

export interface ReleaseSignature {
  algorithm: 'ecdsa-p256-sha256';
  keyId: string;
  value: string;
}

export interface ReleaseSigner {
  readonly mode: 'runner' | 'file';
  readonly identity: ReleaseSignerIdentity | undefined;
  readonly problem: string | undefined;
  sign(canonicalManifest: string): ReleaseSignature;
}
