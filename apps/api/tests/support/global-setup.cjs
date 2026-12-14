const { existsSync } = require('node:fs');
const { delimiter, join } = require('node:path');

module.exports = function globalSetup() {
  process.env.ALPHACI_IGNORE_ENV_FILE = 'true';

  if (process.platform !== 'win32') return;
  const gitBin = join(process.env.ProgramFiles ?? '', 'Git', 'bin');
  if (existsSync(join(gitBin, 'bash.exe'))) {
    process.env.PATH = `${gitBin}${delimiter}${process.env.PATH}`;
  }
};
