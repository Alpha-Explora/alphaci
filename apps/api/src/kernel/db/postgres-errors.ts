export function isForeignKeyViolation(
  error: unknown,
  constraint: string,
): boolean {
  if (typeof error !== 'object' || error === null) return false;
  const { code, constraint: violated } = error as {
    code?: unknown;
    constraint?: unknown;
  };
  return code === '23503' && violated === constraint;
}
