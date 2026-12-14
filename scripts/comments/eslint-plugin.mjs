import { relative } from 'node:path';

import { readBaseline } from './comment-baseline.mjs';
import { REPO_ROOT, proseComments } from './comment-scan.mjs';

const baseline = readBaseline();

const noComments = {
  meta: {
    type: 'suggestion',
    docs: {
      description:
        'Disallow prose comments. Names, types and tests carry meaning; a decision goes in an ADR.',
    },
    schema: [],
    messages: {
      comment:
        'No prose comments. Rename, type or test what this says, or move a decision into an ADR (/delete-comment).',
      overBaseline:
        'This file has {{count}} prose comments; the comment ratchet allows {{allowed}}. New code adds none (/delete-comment).',
    },
  },
  create(context) {
    return {
      Program() {
        const { sourceCode } = context;
        const path = relative(REPO_ROOT, context.filename).replaceAll(
          '\\',
          '/',
        );
        const comments = proseComments(sourceCode.text, path);
        const allowed = baseline[path] ?? 0;
        if (comments.length <= allowed) return;
        const locate = (comment) => ({
          start: sourceCode.getLocFromIndex(comment.start),
          end: sourceCode.getLocFromIndex(comment.end),
        });
        if (allowed > 0) {
          context.report({
            loc: locate(comments[comments.length - 1]),
            messageId: 'overBaseline',
            data: { count: comments.length, allowed },
          });
          return;
        }
        for (const comment of comments) {
          context.report({ loc: locate(comment), messageId: 'comment' });
        }
      },
    };
  },
};

export default {
  meta: { name: 'alphaci-comments' },
  rules: { 'no-comments': noComments },
};
