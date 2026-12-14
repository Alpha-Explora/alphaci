import {
  linesShed,
  listSourceFiles,
  proseComments,
  readSource,
  scanComments,
} from './comment-scan.mjs';

const paths = listSourceFiles(process.argv.slice(2));
const byArea = new Map();
let directives = 0;
let totalLines = 0;

for (const path of paths) {
  const text = readSource(path);
  totalLines += text.split('\n').length;
  const all = scanComments(text, path);
  directives += all.length - all.filter((comment) => !comment.directive).length;
  const prose = proseComments(text, path);
  const area = path.split('/').slice(0, 2).join('/');
  const entry = byArea.get(area) ?? {
    files: 0,
    withComments: 0,
    comments: 0,
    lines: 0,
  };
  entry.files += 1;
  entry.comments += prose.length;
  entry.lines += linesShed(prose);
  if (prose.length) entry.withComments += 1;
  byArea.set(area, entry);
}

const rows = [...byArea.entries()].sort(
  (left, right) => right[1].lines - left[1].lines,
);
const total = rows.reduce(
  (sum, [, entry]) => ({
    files: sum.files + entry.files,
    withComments: sum.withComments + entry.withComments,
    comments: sum.comments + entry.comments,
    lines: sum.lines + entry.lines,
  }),
  { files: 0, withComments: 0, comments: 0, lines: 0 },
);

console.log('area\tfiles\twith comments\tprose comments\tlines shed');
for (const [area, entry] of rows) {
  console.log(
    [area, entry.files, entry.withComments, entry.comments, entry.lines].join(
      '\t',
    ),
  );
}
console.log(
  ['total', total.files, total.withComments, total.comments, total.lines].join(
    '\t',
  ),
);
console.log(
  `\n${total.lines} of ${totalLines} source lines (${((100 * total.lines) / totalLines).toFixed(1)}%) are prose comments a full deletion sheds; ${directives} directives are kept.`,
);
