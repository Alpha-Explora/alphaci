export const bashQuote = (value: string) =>
  "'" + value.replaceAll("'", "'\\''") + "'";

export const psQuote = (value: string) =>
  "'" + value.replace(/['‘’‚‛]/g, '$&$&') + "'";
