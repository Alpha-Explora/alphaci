import path from "node:path";

import oxlint from "eslint-plugin-oxlint";
import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

import comments from "../../scripts/comments/eslint-plugin.mjs";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  globalIgnores([
    ".next/**",
    ".capability-stubs/**",
    "out/**",
    "build/**",
    "coverage/**",
    "next-env.d.ts",
    "coverage/**",
    "scripts/**",
  ]),
  {
    files: ["jest.config.js", "jest.setup.js"],
    rules: {
      "@typescript-eslint/no-require-imports": "off",
    },
  },
  {
    linterOptions: { reportUnusedDisableDirectives: "off" },
  },
  {
    rules: {
      "react-hooks/config": "off",
      "react-hooks/gating": "off",
    },
  },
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
  ...(await oxlint.buildFromConfigFile(path.join(import.meta.dirname, ".oxlintrc.json"), {
    withNursery: true,
  })),
]);

export default eslintConfig;
