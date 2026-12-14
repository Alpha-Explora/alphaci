import path from "node:path";

import oxlint from "eslint-plugin-oxlint";
import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

import comments from "../../scripts/comments/eslint-plugin.mjs";

// Second half of `npm run lint`; Oxlint (.oxlintrc.json) runs first.
const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    ".capability-stubs/**",
    "out/**",
    "build/**",
    "coverage/**",
    "next-env.d.ts",
    "coverage/**",
    // Vendored verbatim from the next-feature-architecture skill so the CI
    // gate does not depend on a private repository. Kept byte-identical to
    // upstream to stay re-syncable, so it is not ours to lint.
    "scripts/**",
  ]),
  // Jest config files must use CommonJS require() — disable the rule for them.
  {
    files: ["jest.config.js", "jest.setup.js"],
    rules: {
      "@typescript-eslint/no-require-imports": "off",
    },
  },
  // Oxlint (.oxlintrc.json) now reports unused disable directives
  // (`--report-unused-disable-directives`), since it owns almost every rule
  // they name. ESLint would call those directives unused because the rules are
  // off here. Oxlint cannot tell an ESLint-only rule apart, so a directive for
  // one (none exist) would be reported too: fix the code instead.
  {
    linterOptions: { reportUnusedDisableDirectives: "off" },
  },
  // Dropped on purpose when Oxlint took over most rules:
  // these two only validate React Compiler plugin options (moduleTypeProvider,
  // environment, dynamicGating, sources). We pass none and the compiler is not
  // enabled in next.config.ts, so neither can report anything, yet each run
  // compiles every file and took 32 s of a 33 s lint. Oxlint has no equivalent
  // because its compiler port takes no such options.
  {
    rules: {
      "react-hooks/config": "off",
      "react-hooks/gating": "off",
    },
  },
  // Forty-one view-models once kept their own `useRef(0)` request counter;
  // each wrote the bump, the capture and the comparison slightly differently,
  // and some forgot to drop answers that land after unmount.
  // useLatestRequestSequence does all three. Oxlint has no no-restricted-syntax.
  {
    files: ["src/**/*.{ts,tsx}"],
    ignores: ["src/**/*.{spec,test}.{ts,tsx}"],
    rules: {
      "no-restricted-syntax": [
        "error",
        ...[
          "UpdateExpression > MemberExpression.argument[property.name='current']",
          "AssignmentExpression[operator='+='] > MemberExpression.left[property.name='current']",
          "VariableDeclarator > BinaryExpression.init[operator='+'] > MemberExpression.left[property.name='current']",
        ].map((selector) => ({
          selector,
          message:
            "Counting requests in a ref: guard async results with useLatestRequestSequence() from '@shared/async/latest-request-sequence' (begin, isCurrent, cancel).",
        })),
      ],
    },
  },
  {
    plugins: { alphaci: comments },
    rules: { "alphaci/no-comments": "error" },
  },
  // Last: turn off every rule .oxlintrc.json runs (the complexity cap, the
  // `_` unused-binding convention and the React Compiler rules live there now),
  // so ESLint keeps only what Oxlint lacks: react/no-deprecated,
  // @next/next/no-location-assign-relative-destination and the
  // react/jsx-uses-* helpers.
  ...(await oxlint.buildFromConfigFile(path.join(import.meta.dirname, ".oxlintrc.json"), {
    withNursery: true,
  })),
]);

export default eslintConfig;
