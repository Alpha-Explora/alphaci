---
type: "Playbook"
title: "Checklist imports and QA history"
description: "Use grouped Feature and test-case imports, the progress tracker, and shared release execution."
tags: [runbook, qa, imports, history]
status: stable
---
# Checklist imports and QA history

## Import stories

A Product Owner or administrator opens **Import** in the Board's toolbar, or **Import stories** on a Board without Features. Download the template or choose an XLSX, CSV or TSV file. Columns named Feature, User story, Acceptance criteria, Priority and Due date are matched, and each one can be changed. Priority is low, medium, high or urgent, and a due date is an Excel date, YYYY-MM-DD, or a date written with slashes, dots or dashes. The other dates in the column decide whether the day or the month comes first, and a date that could be either is refused. When some Feature cells are blank, an option fills them from the row above. Fix row errors in the file and choose it again. **Import** saves every row or none. A story joins the Feature it names, and a new Feature is created when there is none. A story whose title is already in its Feature is skipped and keeps its details, progress and QA results, so the same file can be imported twice.

## Import QA test cases

QA and administrators open **Import test cases** alongside the QA run's test-suite controls. Select the exact Feature/story destination, choose a file, and map Category, Test case and optional Expected result. Import creates categories and cases under that story. Exact existing definitions are skipped; conflicting definitions abort the batch. Modify existing definitions through the version-checked editor. Open-run verdicts require review after new definitions arrive; frozen signed-off reports stay unchanged. Imported status columns are ignored and cannot grant a QA pass or Product Owner acceptance.

The first version supports structured `.xlsx`, `.csv`, and `.tsv` files, up to 2 MB, 1000 data rows and 100 columns. Empty cells with only a style do not count. A CSV may use commas or semicolons, in UTF-8 or in the Windows encoding Excel saves. It reads one selected sheet per import and does not interpret arbitrary PDFs, images, legacy `.xls`, macro workbooks, formulas, or free-form documents. Use the template for reliable grouping. The preview and commit are separate; selecting a file alone never saves it.

## Import Playwright test cases

The test case import also takes a Playwright spec file or JSON report: each describe block becomes a category and each test a test case.

## Find progress and failure history

**Progress and QA history** appears on Project checklist items and QA run items. **Progress and QA activity tracker** appears in Release history, with older frozen reports still available below it. History loads on opening, supports refresh, and pages older records without replacing the current list. It shows QA transitions, defect notes/severity/reproduction steps, developer fix requests, test-case results, Product Owner acceptance and sign-offs. Earlier failure rounds remain visible after a retest. Developer progress is journaled only from installation of the backend migration onward.

Item refusal notifications still lead developers to the Project's returned-work area. Whole-run rejection notifications now use `qa.run.rejected` and the same developer link, with their rejection summary. They do not automatically fail otherwise-passed stories. Reopening and the existing retest flow continue to apply.

## Merge an approved release

Product Owners, QA, Developers and administrators can execute **Merge to main** when the server gate permits it. Developers can use the readiness card in Overview; Studio actions reuse the same single-repository and project-wide merge dialogs and partial-retry handling. QA approval, current heads, complete iteration coverage and Product Owner acceptance remain prerequisites. Verify Hosting separately to confirm the resulting deployment.

## Dependencies and checks

Deploy the matching backend and apply `20261027000000_qa_progress_history.sql` first. A server without the new import/history routes shows an actionable error instead of simulating a successful import. Scope files and API calls live in `checklists/data`, mapping/history presentation rules in `checklists/model`, and interaction state in the `importing` and `history` view models.

Verify role gates, blocked releases, preview-before-save, invalid mappings, duplicate rows, atomic failures, selected-story scope and older history pages. Local browser fixtures verify rendering and responsive layout only; they do not prove target notification delivery, GitHub permissions, migration installation or deployments. External Playwright repository execution remains deferred.
