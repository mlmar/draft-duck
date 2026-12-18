# Draft Duck documentation

Draft Duck ranks NBA players for fantasy basketball category leagues. The public Draft board uses CSV season statistics and the manager’s saved build. Team uses read-only Yahoo authorization to show the manager’s current roster, league comparisons, and hypothetical replacements. Add/drop advice remains disabled in production.

## Start here

Use the [contribution workflow](../CONTRIBUTING.md), [architecture map](architecture/README.md) and current feature guides for [builds](features/builds.md), [onboarding](features/onboarding.md), [Draft](features/draft.md) and [Team](features/team.md). The [product and stack overview](00-product-and-stack.md) describes present behavior. Dated plans and changes record history. If code, tests and a guide disagree, reproduce the behavior and resolve the discrepancy before relying on it.

## Current architecture

- `app/client` renders the TanStack Start SPA and prerendered public pages. Draft profiles persist in local storage, and Yahoo sessions and league selection stay in the current tab. Visiting Team clears the retired manual Team Lab’s `dd.teamRoster` key.
- `app/api` serves public rankings and protected Yahoo endpoints through Fastify. Yahoo session validation precedes league reads. The provider adapter normalizes responses, and adjacent modules own transport and sample collection.
- `app/core` contains shared profile validation, rankings, and Yahoo analysis. The API imports the CSV reader from the Node-only `@draft-duck/core/csv` subpath.

## Contributor checks

Use Node 22 and run `npm ci`, `npm run check`, and `npm test` from the root. All workspaces inherit strict and unused-code checks from the root TypeScript config. Coverage includes workspace sources, core experiment scripts, API fixtures and the stub server, client scripts and Vite config. Prettier checks formatting. **Verify deploy** adds the Pages build and API image smoke. Use `playwright-cli` with Playwright’s bundled browser and a separate profile for browser verification. See [AGENTS.md](../AGENTS.md) for contributor conventions and [deploy.md](deploy.md) for local setup and the production workflow. The [Yahoo stub server](../app/api/test/yahoo-stub-server.ts) supplies local consent and league fixtures.

## How to read these docs

| Doc                                                                                          | When to open it                                          |
| -------------------------------------------------------------------------------------------- | -------------------------------------------------------- |
| [00-product-and-stack.md](00-product-and-stack.md)                                           | Current architecture, API contracts and change standards |
| [M1-foundation.md](M1-foundation.md)                                                         | Workspaces, client home, Fastify health, CSV ingest      |
| [M2-ranking-engine.md](M2-ranking-engine.md)                                                 | Current scoring formula and rank contract                |
| [experiments/ranking/README.md](experiments/ranking/README.md)                               | Frozen five-season ranking experiments and results       |
| [M3-onboarding.md](M3-onboarding.md)                                                         | Quiz and `DraftProfile`                                  |
| [M4-draft-assistant.md](M4-draft-assistant.md)                                               | Ranked table and optional round sections                 |
| [plans/M4-draft-assistant.md](plans/M4-draft-assistant.md)                                   | Historical M4 implementation plan                        |
| [plans/2026-09-21-quiz-centered-ux.md](plans/2026-09-21-quiz-centered-ux.md)                 | Quiz-first onboarding and board UX direction             |
| [plans/2026-09-22-design-system.md](plans/2026-09-22-design-system.md)                       | Visual system, mobile chrome, draft Settings drawer      |
| [M5-extensibility.md](M5-extensibility.md)                                                   | NBA adapter, suggestion hook, external provider seams    |
| [deploy.md](deploy.md)                                                                       | Pages + Cloud Run, WIF, GitHub Actions                   |
| [plans/2026-09-25-deploy-review.md](plans/2026-09-25-deploy-review.md)                       | Review follow-up for the first public deploy             |
| [plans/2026-09-26-punt-complement-reweight.md](plans/2026-09-26-punt-complement-reweight.md) | Tuner 0–3, stance presets, onboarding chart mix          |
| [plans/2026-09-26-onboarding-chart.md](plans/2026-09-26-onboarding-chart.md)                 | Weight chart, two opens, locked Not sure question bank   |
| [plans/2026-09-28-onboarding-g-review.md](plans/2026-09-28-onboarding-g-review.md)           | Review follow-up: comments, walk guards, no migrate      |

M1–M5 record the original draft-board milestones and extension plans. The current architecture above reflects later Yahoo work.

Product specs stay in `docs/M1`–`docs/M5`. [`docs/plans/`](plans/README.md) contains historical implementation plans. Dated implementation notes live in [`docs/changes/`](changes/).
