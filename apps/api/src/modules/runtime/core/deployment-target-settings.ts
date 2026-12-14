import type { RenderEnvironmentName } from '@alphaci/api-contracts';

const RENDER_ENVIRONMENT_NAMES: readonly RenderEnvironmentName[] = [
  'dev',
  'test',
  'uat',
  'production',
];

export function renderEnvironmentNameOf(
  providerMetadata: Readonly<Record<string, unknown>> | null | undefined,
): RenderEnvironmentName | null {
  const value = providerMetadata?.['renderEnvironmentName'];
  return RENDER_ENVIRONMENT_NAMES.find((name) => name === value) ?? null;
}
