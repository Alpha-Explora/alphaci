export function createRepositoryHref(
  groupId: string,
  deliveryProjectId?: string,
): string {
  const params = new URLSearchParams({ tab: 'setup', group: groupId });
  if (deliveryProjectId) params.set('project', deliveryProjectId);
  return `/workflows?${params.toString()}`;
}

export function importRepositoriesHref(
  groupId?: string | null,
  deliveryProjectId?: string | null,
): string {
  const params = new URLSearchParams();
  if (groupId) params.set('group', groupId);
  if (deliveryProjectId) params.set('project', deliveryProjectId);
  const query = params.toString();
  return query ? `/workflows/import?${query}` : '/workflows/import';
}
