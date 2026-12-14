---
name: delete-comment
description: Sweep code comments in part of the repo. Classify each prose comment as tautology, stale, excuse or decision record, then delete it, file an issue for an excuse, and move a decision into an ADR. Lowers the comment ratchet. Use for /delete-comment, "clean up comments", or when check:comments or alphaci/no-comments fails.
---

# Delete comments

Code says what it does through names, types and tests. A comment either repeats that, goes out of date, excuses a shortcut
others then copy, or records a decision the code cannot show. Only the last is worth keeping, and it belongs in an ADR
(ADR-0026).

## Tools

Run from the repository root.

```bash
node scripts/comments/comment-inventory.mjs [path...]     # totals per area: prose comments, files, lines a full deletion sheds
node scripts/comments/list-comments.mjs <path>...         # each comment as file:line, its text, and the code under it
node scripts/comments/delete-comments.mjs <file:line>...  # delete those comments, code untouched
node scripts/comments/delete-comments.mjs --all <path>... # delete every prose comment under the paths
npm run check:comments                                    # the ratchet; `-- --update` banks reductions
npm run test:comments                                     # the scanner's own tests
```

A comment is one block: adjacent `//` lines on their own are one comment, and a JSX `{/* ... */}` goes with its braces.
Directives are not prose and are never listed or deleted: `eslint-…` and `oxlint-…` pragmas, `@ts-expect-error` and other
`@ts-` pragmas, `prettier-ignore`, coverage pragmas, `@jest-environment`, bundler hints, triple-slash references, JSDoc
type annotations in `.js`/`.cjs`/`.mjs` files, and generated-file markers ("Generated from …", "do not edit").

## Steps

1. Pick a slice, usually one module or feature folder (`apps/api/src/modules/runtime`, `apps/web/src/features/hosts`), and
   run `list-comments` on it. Save the output to a scratch file and read all of it.
2. Classify every comment:
   - **Tautology:** repeats the name, signature, type, the next line, or what an ADR already says. Delete.
   - **Stale:** describes code, routes, files, tickets or designs that no longer exist ("used to", "previously", "since
     PR #…", a path that is gone). Check the reference before deciding. Delete.
   - **Excuse:** justifies a shortcut: "for now", "temporary", "legacy", "compatibility", "an older client still sends",
     "kept for historical rows", a stub that always answers the same thing, a dead field, an empty `catch` that ignores an
     error. Delete it and file an issue that names the shortcut, every place it lives (grep for the same excuse in other
     files) and what removing it needs. One issue per shortcut, labelled `tech-debt`:
     `gh issue create --title "…" --body-file <file> --label tech-debt`. Confirm in code that the shortcut is real first.
   - **Decision record:** a non-obvious why the code cannot say: a domain rule with its reason, a security or privacy
     choice ("never returned", "never stored"), a concurrency or ordering choice, a deliberate trade-off. Move it into the
     ADR that owns the area, or into ADR-0026's register when none does, then delete the comment.
3. Before deleting, ask whether a better name, a type or a test would carry the meaning. Make that change when it is small.
4. Delete with `delete-comments.mjs`. Then format, but only files Prettier owns (`apps/*/src`, `apps/*/tests`,
   `packages/api-contracts`): `npx prettier --write <files>` from the repository root. Root scripts, `knip.ts` and the
   ESLint configs are not Prettier-formatted; tidy those by hand.
5. Verify: the workspace's `typecheck`, `lint` and tests. Deleting the only comment in an empty block trips `no-empty`:
   that block is the excuse, so file it and make the code say what it does (return, rethrow, or handle).
6. `npm run check:comments -- --update` banks the reduction. Commit the lower `scripts/comments/comments.baseline.json`
   with the change.

## Where decisions go

| Area | ADR |
|---|---|
| Context ownership, module boundaries | ADR-0001 |
| Composition, packs, editions, capabilities and their options | ADR-0003, 0007, 0009, 0010, 0017 to 0022, 0024 |
| Provider plugins and ports | ADR-0004 |
| Outbox and events | ADR-0005 |
| Stacks and toolchains | ADR-0006 |
| Member directory | ADR-0011 |
| Deployment targets and environments | ADR-0012 |
| QA runs and requirements | ADR-0013, ADR-0014 |
| GitHub activity, pull-request-only branches, pipeline owners | ADR-0015, ADR-0025 |
| Web feature-sliced MVVM | ADR-0016 |
| On-prem bound addresses | ADR-0023 |
| Anything else | ADR-0026 register, under a heading for the area |

## Rules

- New code adds no prose comments. `check:comments` (CI) fails when a file gains one, and ESLint's `alphaci/no-comments`
  reports each comment in a file the baseline allows none.
- An ADR entry states the decision in the present tense, with no history ("we used to", "since PR X").
- Decide each comment on its own. When unsure between tautology and decision, delete; a real decision costs one line in
  an ADR.
- A renamed file starts at zero in the baseline. Sweep a file's comments before moving it, or move its baseline entry.
- Never edit the baseline by hand to raise a count.
