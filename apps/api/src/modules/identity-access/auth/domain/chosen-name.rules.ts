export const CHOSEN_NAME_MAX = 60;

export function cleanChosenName(name: string | null): string | null {
  return name?.normalize('NFC').trim().replace(/\s+/g, ' ') || null;
}

export function isUsableName(name: string): boolean {
  return (
    [...name].length <= CHOSEN_NAME_MAX &&
    /\p{L}/u.test(name) &&
    !/\p{C}/u.test(name)
  );
}
