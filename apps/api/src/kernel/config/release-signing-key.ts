import { createHash, createPrivateKey, createPublicKey } from 'node:crypto';
import { readFile } from 'node:fs/promises';

import {
  RELEASE_SIGNING_LAB_KEY_PATH_ENV,
  RELEASE_TRUST_KEYS_ENV,
} from './release-signing.config';

export async function readLabSigningKey(keyPath: string): Promise<string> {
  let pem: string;
  try {
    pem = await readFile(keyPath, 'utf8');
  } catch {
    throw new Error(
      `${RELEASE_SIGNING_LAB_KEY_PATH_ENV} points to a file that cannot be read`,
    );
  }
  const problem = p256PrivateKeyProblem(pem, RELEASE_SIGNING_LAB_KEY_PATH_ENV);
  if (problem !== undefined) throw new Error(problem);
  return pem;
}

export function p256PrivateKeyProblem(
  pem: string,
  setting: string,
): string | undefined {
  let keyType: string;
  let namedCurve: string | undefined;
  try {
    const key = createPrivateKey(pem);
    keyType = key.asymmetricKeyType ?? '';
    namedCurve = key.asymmetricKeyDetails?.namedCurve;
  } catch {
    return `${setting} does not contain a PEM private key`;
  }
  if (keyType !== 'ec' || namedCurve !== 'prime256v1') {
    return `${setting} must contain a P-256 private key`;
  }
  return undefined;
}

export function labSigningKeyId(labPem: string): string {
  const der = publicKeyDer(labPem);
  if (der === undefined) throw new Error('lab signing key is not a usable key');
  return 'sha256:' + createHash('sha256').update(der).digest('hex');
}

export function parseTrustKeys(
  trustKeysJson: string | undefined,
): Record<string, string> | undefined {
  let parsed: unknown;
  try {
    parsed = JSON.parse(trustKeysJson || '{}');
  } catch {
    return undefined;
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return undefined;
  }
  return Object.fromEntries(
    Object.entries(parsed).filter(
      (entry): entry is [string, string] => typeof entry[1] === 'string',
    ),
  );
}

export function kmsTrustProblem(
  keyVersion: string,
  trustKeysJson: string | undefined,
): string | undefined {
  const keys = parseTrustKeys(trustKeysJson);
  if (keys && Object.hasOwn(keys, keyVersion)) return undefined;
  return `${RELEASE_TRUST_KEYS_ENV} must map the Cloud KMS key version ${keyVersion} to its public PEM, keyed by that exact name.`;
}

export function labTrustProblem(
  labPem: string,
  trustKeysJson: string | undefined,
): string | undefined {
  const keyId = labSigningKeyId(labPem);
  const keys = parseTrustKeys(trustKeysJson);
  if (!keys || !Object.hasOwn(keys, keyId)) {
    return `${RELEASE_TRUST_KEYS_ENV} has no entry for the lab key ID ${keyId}. Add the one-line trust setting from the on-prem runbook, Part 4 step 13.`;
  }
  const trusted = publicKeyDer(keys[keyId] ?? '');
  const own = publicKeyDer(labPem);
  if (trusted === undefined || own === undefined || !trusted.equals(own)) {
    return `${RELEASE_TRUST_KEYS_ENV} maps ${keyId} to a PEM that is not the public key of ${RELEASE_SIGNING_LAB_KEY_PATH_ENV}.`;
  }
  return undefined;
}

function publicKeyDer(pem: string): Buffer | undefined {
  try {
    return createPublicKey(pem).export({ type: 'spki', format: 'der' });
  } catch {
    return undefined;
  }
}
