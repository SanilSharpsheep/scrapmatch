# Website workflow

How to change, check and review a website in this project. It is scoped to this
one project.

## Words to use

| Say | It means |
| --- | --- |
| "Quick check" | Test the current change and its likely side effects. |
| "Audit this website" | Read-only review: ranked findings, steps to reproduce, evidence. No edits. |
| "Fix and verify" | Repair confirmed problems in scope, then re-run the affected checks. |
| "Demo ready" | Full review, a judge's walkthrough of the main task, a clear verdict and open risks. Publish and submit nothing. |

## Rules for every task

1. State the outcome the user wants and one measurable check for it. For a bug,
   reproduce it first when practical. Keep what you saw apart from what you guess.
2. Pick the smallest check that covers the risk (table below).
3. UI work: look at a phone width and a desktop width. Check clipping, 200% text
   zoom, contrast, touch targets, visible focus, keyboard order, focus return
   from dialogs, labels and error recovery. Aim for WCAG 2.2 AA and list what
   still needs a person. Keep the existing design.
4. In fix mode, make small changes, add a regression test where practical and
   re-run what it affects. In review mode, report only. Never weaken a test.
   Separate old failures from new ones.
5. Order of importance: data loss, wrong fit results and blocked tasks; then
   accessibility barriers, confusing controls and slowness; polish last.
6. Use made-up test data only. No telemetry, session recording or analytics
   unless the owner approves it.

## Publishing

`.github/workflows/pages.yml` puts the app online on **every push to `main`**.
Treat a push or merge to `main` as publishing: get the owner's approval first.
The workflow runs lint, unit tests and the build (which type-checks). It does
not run the browser journeys or the accessibility scan, so run `npm run check`
before asking to push.

## Choose checks by risk

| Change | Run |
| --- | --- |
| Documentation | Read it through and test its links. |
| Logic in `src/domain` or `src/data` | `npm run check:quick` |
| One screen or component | `npm run check:quick`, then the affected journey in a browser. |
| Saved data, navigation, shared components | `npm run check` |
| Demo, submission, release | `npm run check`, then the full review below. |

## Commands

Node 22.12+ or 24+. Run `npm ci` after a fresh copy.

| Command | Covers |
| --- | --- |
| `npm run check:quick` | Lint, types, unit and property tests. |
| `npm run check` | The above, a production build, and every browser journey (including the accessibility scan) against that build. It builds once; do not build again first. |
| `npm run test:e2e` | Browser journeys against the dev server, for faster UI loops. |
| `npx playwright test a11y` | Only the accessibility scan. |
| `npx vitest run properties` | Only the property tests. |

Set `PLAYWRIGHT_CHROME` to a Chrome path if Playwright's browser is not installed.

## What the tests protect

- `tests/properties.test.ts`: every drawn part of a reported fit is inside the
  margin and apart from the others; sizes survive typing and printing in
  millimeters and inches; another thickness never fits; importing twice adds nothing; leftovers never exceed what a cut left; a part that fits
  only when turned is refused with turning off.
- A property failure prints `seed`, `path` and the smallest failing case. Keep
  all three. Pass `{ seed, path, endOnFailure: true }` to `fc.assert` to replay.
- `e2e/a11y.spec.ts`: an axe scan of the main screens and dialogs. A pass does
  not prove WCAG compliance.

## Full review

1. `npm run check`.
2. Walk the main task by hand on phone and desktop width: enter a part, read the
   answer, mark the piece used, save the leftover, refresh, undo.
3. Keyboard only, then 200% zoom, then reduced motion.
4. Performance on `/` and `/#sample` (below).
5. Note what was not tried: real phones and cameras, Safari, Firefox, screen
   readers, printers, real scrap.

### Performance

With `npm run build && npm run preview` running:

    npx lighthouse http://localhost:4173/#sample --only-categories=performance --view

Lighthouse is downloaded on demand, not added to the project. Run it three times
on the same machine and compare the middle result. Record for 1.5.0,
27 December 2026, Linux container **without a graphics card**, default mobile
throttling:

| Page | Performance | Largest paint | Blocking time | Layout shift |
| --- | --- | --- | --- | --- |
| `/` | 98 | 0.8 s | 60 ms | 0.097 |
| `/#sample` | 98 | 1.7 s | 110 to 120 ms | 0 |

A version with a 3D view scored much lower on the same machine (about 70, with
seconds of blocking time), partly because there was no graphics card. If you add
animation or 3D, compare against this table and check on a real phone.

## Tools

| Tool | Use it for | Status here |
| --- | --- | --- |
| Vitest | Logic. | In the project. |
| fast-check | Rules about sizes, quantities and merging. | In the project. |
| Playwright | Journeys, layouts, browsers. Prefer role and label selectors. | In the project. |
| axe (`@axe-core/playwright`) | Automated accessibility scan. | In the project. |
| Oxlint, TypeScript | Static checks. | In the project. |
| Lighthouse | Speed. | On demand with `npx`. |
| Chrome DevTools MCP | Hard browser bugs, slow interactions. Use a separate test profile. | Use if your agent has it; otherwise Playwright traces. |
| gstack, Vercel Agent Skills | Architecture or React and UI review. | Use if already installed. Pick one review approach, not several. |
| Lighthouse CI | Comparing builds automatically. | Not set up. The Pages workflow is the only CI. |

## Troubleshooting

- **`npm` or Playwright complains about Node:** run `node -v`. With nvm:
  `nvm install 24 && nvm use 24`.
- **Browser missing:** `npx playwright install chromium`, or set
  `PLAYWRIGHT_CHROME`.
- **Port in use:** dev tests use 5893, build tests 4893, preview 4173.
- **A browser test fails:** `npx playwright show-trace <trace.zip>` shows each step.
- **A journey fails on a console warning or a request to another site:** that is
  intended. Fix the cause.
