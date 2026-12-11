export interface HorizontalSpan {
  left: number;
  right: number;
}

export function revealScrollDelta(
  strip: HorizontalSpan,
  item: HorizontalSpan,
  padding = 12,
): number {
  if (item.left < strip.left) return item.left - strip.left - padding;
  if (item.right > strip.right) return item.right - strip.right + padding;
  return 0;
}
