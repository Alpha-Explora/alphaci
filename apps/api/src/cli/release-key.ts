import {
  createHash,
  createPrivateKey,
  createPublicKey,
  generateKeyPairSync,
} from 'node:crypto';

export function generateP256PrivateKeyPem(): string {
  const { privateKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' });
  return privateKey.export({ type: 'pkcs8', format: 'pem' }).toString();
}

export function p256KeyProblem(
  pem: string,
  setting: string,
): string | undefined {
  let keyType: string | undefined;
  let namedCurve: string | undefined;
  try {
    const key = createPrivateKey(pem);
    keyType = key.asymmetricKeyType;
    namedCurve = key.asymmetricKeyDetails?.namedCurve;
  } catch {
    return `${setting} does not contain a PEM private key.`;
  }
  if (keyType !== 'ec' || namedCurve !== 'prime256v1') {
    return `${setting} must contain a P-256 private key.`;
  }
  return undefined;
}

export function releaseKeyId(pem: string): string {
  const der = createPublicKey(createPrivateKey(pem)).export({
    type: 'spki',
    format: 'der',
  });
  return `sha256:${createHash('sha256').update(der).digest('hex')}`;
}
