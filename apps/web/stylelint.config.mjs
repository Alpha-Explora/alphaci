const warn = { severity: "warning" };

const NO_RAW_RGBA = {
  "/^(color|background|background-color|border|border-color|box-shadow|fill|stroke|outline-color)$/":
    [/rgba?\(/],
};

const TOKEN_MESSAGE =
  "Use a token from shared/styles/tokens.css. globals.css accumulated 220 hex " +
  "literals and 1,166 rgba() values against 191 tokens — a 7:1 ratio that made " +
  "theming impossible. Raw literals are how that happened.";

/** @type {import('stylelint').Config} */
export default {
  extends: "stylelint-config-standard",
  ignoreFiles: ["src/app/globals.css", "**/node_modules/**", ".next/**"],

  rules: {
    "color-no-hex": [true, { message: TOKEN_MESSAGE }],
    "declaration-property-value-disallowed-list": NO_RAW_RGBA,
    "declaration-no-important": true,

    "selector-not-notation": "simple",

    "declaration-block-no-redundant-longhand-properties": [
      true,
      { ignoreShorthands: ["overflow"] },
    ],

    "property-no-vendor-prefix": null,

    "custom-property-pattern": null,
    "selector-class-pattern": null,
    "no-descending-specificity": null,
    "media-feature-range-notation": null,
    "color-function-notation": null,
    "color-function-alias-notation": null,
    "alpha-value-notation": null,
    "comment-empty-line-before": null,
    "custom-property-empty-line-before": null,
    "declaration-empty-line-before": null,
    "rule-empty-line-before": null,
  },

  overrides: [
    {
      files: ["src/shared/styles/tokens.css"],
      rules: {
        "color-no-hex": null,
        "declaration-property-value-disallowed-list": null,
      },
    },
    {
      files: ["src/styles/**/*.css", "src/components/**/*.css"],
      rules: {
        "declaration-property-value-disallowed-list": [NO_RAW_RGBA, warn],
        "color-no-hex": [true, { message: TOKEN_MESSAGE, ...warn }],
        "declaration-no-important": [true, warn],
        "no-duplicate-selectors": [true, warn],
        "declaration-property-value-keyword-no-deprecated": [true, warn],
        "property-no-deprecated": [true, warn],
        "length-zero-no-unit": [true, warn],
      },
    },
  ],
};
