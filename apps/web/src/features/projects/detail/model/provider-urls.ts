import type { DeploymentTarget } from '@/shared/api/contracts';

export function providerPublicUrl(target: DeploymentTarget): string | null {
  if (typeof target.publicUrl === 'string' && target.publicUrl.trim()) {
    return target.publicUrl.trim();
  }

  if (target.provider === 'render') {
    const metadataUrl = target.providerMetadata?.renderServiceUrl;
    if (typeof metadataUrl === 'string' && metadataUrl.trim()) {
      return metadataUrl.trim();
    }
    return target.providerProjectName
      ? `https://${target.providerProjectName}.onrender.com`
      : null;
  }

  if (target.provider === 'vercel') {
    return target.providerProjectName
      ? `https://${target.providerProjectName}.vercel.app`
      : null;
  }

  return null;
}

export function providerDisplayName(
  provider: DeploymentTarget['provider'],
): string {
  if (provider === 'vercel') return 'Vercel';
  if (provider === 'onprem-compose') return 'On-prem host';
  return 'Render';
}
