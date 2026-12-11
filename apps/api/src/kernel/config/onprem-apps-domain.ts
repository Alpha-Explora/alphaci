export interface OnpremAppsDomain {
  domain: string;
  labelSuffix: string;
}

const LABEL_SUFFIX = /^[a-z0-9](?:[a-z0-9-]{0,30}[a-z0-9])?$/;
const MAX_LABEL = 63;

export function resolveOnpremAppsDomain(
  get: (key: string) => string | undefined = (key) => process.env[key],
): OnpremAppsDomain | undefined {
  const domain = get('ONPREM_APPS_DOMAIN')?.trim().toLowerCase();
  if (!domain) return undefined;
  const labelSuffix = get('ONPREM_APPS_LABEL_SUFFIX')?.trim().toLowerCase();
  if (!labelSuffix) return { domain, labelSuffix: '' };
  return LABEL_SUFFIX.test(labelSuffix) ? { domain, labelSuffix } : undefined;
}

export function onpremAppsHostEnding(apps: OnpremAppsDomain): string {
  return apps.labelSuffix
    ? `-${apps.labelSuffix}.${apps.domain}`
    : `.${apps.domain}`;
}

export function onpremAppsAddress(
  apps: OnpremAppsDomain,
  name: string,
): string {
  const room = MAX_LABEL - (apps.labelSuffix ? apps.labelSuffix.length + 1 : 0);
  const base = name
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-+/, '')
    .slice(0, room)
    .replace(/-+$/, '');
  return `https://${base}${onpremAppsHostEnding(apps)}`;
}
