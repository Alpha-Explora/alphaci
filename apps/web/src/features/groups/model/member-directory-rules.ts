function errorStatus(cause: unknown): number | null {
  return typeof cause === 'object' &&
    cause !== null &&
    'status' in cause &&
    typeof cause.status === 'number'
    ? cause.status
    : null;
}

export function serverErrorMessage(cause: unknown): string | null {
  if (typeof cause !== 'object' || cause === null || !('details' in cause)) {
    return null;
  }
  const details = cause.details as { message?: unknown } | null | undefined;
  const message = details?.message;
  if (Array.isArray(message)) {
    const parts = message.filter(
      (part): part is string => typeof part === 'string',
    );
    return parts.length > 0 ? parts.join(', ') : null;
  }
  return typeof message === 'string' && message.trim() ? message : null;
}

export function describeDirectoryError(cause: unknown): string {
  if (errorStatus(cause) === 403) {
    return 'Only a group lead can add members.';
  }
  return (
    serverErrorMessage(cause) ??
    'The organization member list is unavailable. Please try again.'
  );
}

export function describeAddMemberError(cause: unknown): string {
  const status = errorStatus(cause);
  if (status === 403) {
    return "You're not allowed to add members to this group.";
  }
  const message = serverErrorMessage(cause);
  if (message) return message;
  return status === null
    ? 'The member could not be added. Please try again.'
    : `The member could not be added (${String(status)}).`;
}

export function emptyDirectoryMessage(search: string): string {
  const term = search.trim();
  return term
    ? `No organization members match "${term}".`
    : 'Everyone in the organization is already in this group.';
}
