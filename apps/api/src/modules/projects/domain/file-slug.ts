export function fileSlug(value: string): string {
  const dashed = value.toLowerCase().replaceAll(/[^a-z0-9-]+/g, '-');
  let start = 0;
  let end = dashed.length;
  while (start < end && dashed[start] === '-') start += 1;
  while (end > start && dashed[end - 1] === '-') end -= 1;
  return dashed.slice(start, end);
}
