export interface CriteriaLine {
  keyword: string | null;
  text: string;
  startsGroup: boolean;
}

const BULLET = /^(?:[-*•]|\d{1,2}[.)])\s+/;
const KEYWORD = /^(given|when|then|and|but)\b[:,]?\s+/i;

export function criteriaLines(criteria: string): CriteriaLine[] {
  return criteria
    .split(/\r?\n/)
    .map((line) => line.trim().replace(BULLET, ''))
    .filter(Boolean)
    .map((line, index) => {
      const word = KEYWORD.exec(line);
      const keyword = word?.[1]
        ? word[1].charAt(0).toUpperCase() + word[1].slice(1).toLowerCase()
        : null;
      return {
        keyword,
        text: word ? line.slice(word[0].length) : line,
        startsGroup: index > 0 && keyword === 'Given',
      };
    });
}
