---
type: "Design Specification"
title: Visual identity
description: AlphaCI's colours, logo, and the rules for using them in the web app.
tags: [web, design, theme, logo]
status: stable
---

# Visual identity

AlphaCI uses warm charcoal and paper neutrals with one brand colour, Terracotta Rust. Every colour is a token in `apps/web/src/shared/styles/tokens.css`, which is the source for exact values.

## Colour roles

| Role | Token | Use |
|---|---|---|
| Brand | `--brand` | Links, icons, focus rings and the selected item |
| Filled brand | `--brand-strong`, `--brand-strong-hover` | Buttons and other fills that carry text |
| Text on a filled brand | `--on-brand` | White text, on `--brand-strong` only |
| Running and information | `--accent-steel` | Work in progress and neutral notices |
| Success, warning, danger | `--success`, `--warning`, `--danger` | Status only |
| Status pills | `--status-*-tint` with `--status-*-text` | Opaque pairs that keep their contrast on any surface |
| Washes and hairlines | `--tint-*` | Mixed with transparent through `color-mix()` |

`--terracotta-*`, `--ink-*`, `--stone-*` and `--paper-*` are fixed in both themes. They are for surfaces that stay dark or light whichever theme is on, such as the site footer.

## Rules

- White text never sits on `--brand`. In the dark theme that pair is only 3.15:1.
- A running state never uses the brand colour, because terracotta sits close to warning and danger.
- Status always has a label or an icon as well as a colour.
- Text meets 4.5:1 and control edges meet 3:1. `tests/unit/shared/styles/token-contrast.test.ts` checks the token pairs in both themes.

## Logo

`BrandMark` in `apps/web/src/shared/layout/brand-mark.tsx` draws the logo. The `lockup` variant is the mark with the AlphaCI wordmark, and `icon` is the mark alone. `tone="on-dark"` is for surfaces that stay dark in the light theme.

- `BrandRings` draws the two rings of the mark as a quiet background shape. The login page uses it.
- Nothing is added to the logo. "by Alphaexplora" is plain text at the foot of the sidebar and the login page.
- `NEXT_PUBLIC_ALPHACI_INSTANCE_LABEL` names an instance. The label shows as a pill in the header and on the login page, and replaces the browser tab title. The internal site sets it to `AlphaCI Internal`, and other deployments leave it unset. It is read when the web app is built.
- The browser tab and home-screen icons place the mark on a dark tile. The original artwork is in `apps/web/brand/`.
