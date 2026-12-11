const ESC = '\\u001b';
const CSI = `${ESC}\\[[0-?]*[ -/]*[@-~]`;
const OSC = `${ESC}\\][^\\u0007\\u001b]*(?:\\u0007|${ESC}\\\\)`;
const OTHER = `${ESC}[@-Z\\\\-_]`;
const ANSI_PATTERN = new RegExp(`${CSI}|${OSC}|${OTHER}`, 'g');

export function stripAnsi(text: string | null | undefined): string {
  if (!text) return '';
  return text.replace(ANSI_PATTERN, '');
}
