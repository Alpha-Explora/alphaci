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

## Pipeline

The Pipeline tab lists the commits at the left and shows the chosen one at the right, the newest until another is picked. Each commit has its result and a mark per workflow. The chosen commit shows its stages, the stage that failed, and every workflow of the repository with its result, its jobs and its logs. A workflow with no run on the commit is listed with the stage's verdict, or as No result when AlphaCI has no report. A commit with no report fails when the newest run of any of its workflows failed. On a narrow screen the list and the commit take turns.

## Pull requests

The tab is a plain list, one row each: an icon with its own shape for open, draft, merged or closed, the title, who opened it, and its branches. Opening one replaces the list.

The title and branches of a pull request share the top row with its checks: the count and one mark per AlphaCI stage, at the right. Below, the changed files are at the left and the decision is at the right, where it stays in view while the files scroll. The full list of checks opens above the files, by itself when one failed or is running. The decision is Review, in a Project with a dev lead, then Merge, with a thin line between them. There are no cards. Only one button is filled at a time: Approve while the dev lead's review is waiting, and Merge after that. The text box for asking for changes, or for merging without approval, shows once its button is pressed. On a narrow screen the checks go under the title, and the decision comes before the files.

## New pull request

The page asks one question first: which branch to merge. The top row holds the type (Feature to dev, dev to uat, Custom), Cancel and Create pull request. The row below reads as a sentence, Merge one branch into another, and a branch the type fixes is shown as plain text. Until a branch is chosen, the page lists the branches with a search, and pipeline branches come last. After that, the title, description and changed files are at the left, and the counts, commits and draft option at the right. A narrow screen puts the counts, commits and draft option above the files.

## Create repository

The wizard fills the page panel. Its three steps run across the top, each step has two cards side by side, and the buttons stay in a bar at the bottom. Repository asks for the Project, the name and the visibility at the left, and the stack, workflow recipe, runtime and coverage at the right. Hosting picks the host and its variables, with a uat and a Production value beside each key. Review lists the choices and says how many variables each environment has.

An empty Hosting tab holds one form across the page: the provider, which follows the repository's stack, and a new or existing service at the left, and the service's name, branch, root directory and commands at the right. A setup error is red.

## Home

Home has no cards and few words. Figures, short rows and bars sit on the page, with space and thin lines between them.

- An icon with its own shape shows a result: a tick, a cross, a ring for running, an exclamation mark or a dash. Its name shows on hover and is read by screen readers. Longer details of a row are in its tooltip.
- A row of figures comes first. The lists are below, in two columns.
- A Project's Board is one bar, split into To do, In progress, In QA and Done, with the story count in each part. The bar opens the Board. The four stages are those of the Board, so a Board with its own columns is counted by stage.
- A Product owner and an admin see Needs attention, Projects and Latest runs. Needs attention holds failing branches, then repositories with a health problem, then work ready to ship, then unfinished setup. A health problem opens Health findings in the Settings tab of that repository. Projects has one row per Project, failing ones first, with its Board and one result each for dev, uat and main, the worst among its repositories.
- A Developer and the QA Team see the Board of their own Projects.
- From 1024px wide and 650px tall, Home is laid out to fit the window. The window's height sets how many rows a list shows, and arrows turn its pages. Narrower screens scroll.
- Home has no keyboard shortcuts.

## Admin

The Admin pages sit in the page frame, with one tab each for Users, Organizations, Feedback, System and Instances. Organizations shows only when more than one GitHub organization is allowed, and Instances only to a super admin where the overview is on. Lists and settings are cards with thin lines between their rows, and each row has its status beside its name and its buttons at the right. A row of Users opens the person, whose page has their role and special access first and their history below. On a phone the tabs still fit, each user becomes a card, and buttons move under the text.

## Page frame

`AppFrame` in `apps/web/src/features/workspace/selection/` draws every signed-in page. Its rules are in `apps/web/src/styles/app-shell.css`.

| Part | Holds |
|---|---|
| Team column, 44px | The logo mark, which opens Home, a square for each team the viewer can open (every team, for an admin), which switches to it, a + for people who can create one, and the avatar, which opens the account menu with Sign out |
| Left panel, 148px open and 44px closed | The team's name, the viewer's login and role, the links, and the toggle at its foot |
| Strip, 46px | The page title, the path to it, the repository picker on a Project's page, the page's actions and the instance label |
| Page panel | The page, which scrolls inside it |

- The panel is open until the viewer closes it. The toggle and Ctrl+B or Cmd+B switch it, and dragging its edge sets a width from 140 to 280px. The browser remembers both.
- Below 1024px the panel starts closed and opens over the page. Below 768px the team column and the panel are hidden until the menu button in the strip opens them.
- A team's colour is one of `--team-1` to `--team-6`, chosen from its id, so it never changes. White text on each meets 4.5:1.
- The repository picker shows for Developers and admins in a Project with two or more repositories. Board, QA Studio, PO Studio and Release cover the whole Project, so they leave it out.
- A Project's tabs start at the left of the page. The open tab has bold text and a terracotta underline. The preview controls of QA Studio and PO Studio sit at the right of the same row.
- The Projects page shows cards or a list. The two-button switch in the strip changes it, and the browser remembers the choice. Phones always show one column.
- Printing keeps the page and its title, and leaves out the rest of the frame.

A project page names the Project in the strip only. On Overview, the environments (Production, UAT) and the Clone box share the first row. A badge shows there only for a repository that is not provisioned yet or that is external. A service its host has suspended reads Suspended in place of Live, with the reason above its logs and no Visit button.

## Rules

- White text never sits on `--brand`. In the dark theme that pair is only 3.15:1.
- A running state never uses the brand colour, because terracotta sits close to warning and danger.
- Status always has a label or an icon as well as a colour.
- Text meets 4.5:1 and control edges meet 3:1. `tests/unit/shared/styles/token-contrast.test.ts` checks the token pairs in both themes.

## Logo

`BrandMark` in `apps/web/src/shared/layout/brand-mark.tsx` draws the logo. The `lockup` variant is the mark with the AlphaCI wordmark, and `icon` is the mark alone. `tone="on-dark"` is for surfaces that stay dark in the light theme.

- `BrandRings` draws the two rings of the mark as a quiet background shape. The login page uses it.
- Nothing is added to the logo. "by Alphaexplora" is plain text at the foot of the left panel and the login page.
- `NEXT_PUBLIC_ALPHACI_INSTANCE_LABEL` names an instance. The label shows as a pill in the strip above each page (hidden on phones) and on the login page, and replaces the browser tab title. The internal site sets it to `AlphaCI Internal`, and other deployments leave it unset. It is read when the web app is built.
- The browser tab and home-screen icons place the mark on a dark tile. The original artwork is in `apps/web/brand/`.

## Scrollbars

Every area that scrolls has a slim rounded thumb and no track, set once in `shared/styles/reset.css`. A feature may hide its scrollbar. It does not set `scrollbar-width: thin` or `scrollbar-color`, which bring the system's own bar back.
