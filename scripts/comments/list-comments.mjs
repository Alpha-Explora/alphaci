import { listSourceFiles, proseComments, readSource } from './comment-scan.mjs';

const CODE_PREVIEW_LINES = 2;

const paths = listSourceFiles(process.argv.slice(2));
let count = 0;

for (const path of paths) {
  const text = readSource(path);
  const comments = proseComments(text, path);
  if (comments.length === 0) continue;
  const lines = text.split('\n');
  for (const comment of comments) {
    count += 1;
    console.log(`## ${path}:${comment.line}`);
    console.log(comment.raw.replace(/^\s+/gm, '  '));
    const code = lines
      .slice(comment.endLine, comment.endLine + CODE_PREVIEW_LINES)
      .map((line) => `  > ${line.trim()}`)
      .join('\n');
    console.log(
      comment.ownLines
        ? code
        : `  > (trailing) ${lines[comment.line - 1].trim()}`,
    );
  }
}

console.error(`${count} prose comments in ${paths.length} files`);
