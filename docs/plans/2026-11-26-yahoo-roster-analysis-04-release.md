# Validate and release the Yahoo roster workspace

**Revision:** Seeded from the approved 2026-11-26 [project plan](2026-11-26-yahoo-roster-analysis.md). **Status:** Release configuration implemented. Live validation and release approval are pending.

## 1. Objective and scope

Extend the existing Cloud Run and GitHub Pages runtime, validate the integrated change, and release the backend before the client. Public rollout requires live Yahoo validation, resolved blocking findings, and explicit release approval.

## 2. Acceptance criteria

| #     | Observable outcome                                                                                                                                       | Check method                                                                                                 | Owner          | Status                                                                     |
| ----- | -------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ | -------------- | -------------------------------------------------------------------------- |
| A1    | The production Pages build supports a cold Team open and the signed-out CSV board. The public API works without Yahoo or Supabase configuration.         | Build, fallback assertions, desktop and mobile browser smoke tests, and public Fastify endpoint smoke tests. | Main           | Passed locally                                                             |
| A2–A5 | The integrated flow connects a real Yahoo account, identifies its league and team, and matches credited season totals, matchup, and pickup availability. | Authorized Yahoo comparison for each applicable criterion and an integrated fresh-context review.            | Main, reviewer | Fixtures passed. Authoritative live comparison pending.                    |
| A6    | Sign-out and expiry invalidate or clear the relevant state, with OAuth credentials confined to the backend and approved auth storage.                    | Browser and Supabase inspection and production smoke test through sign-out.                                  | Main           | Browser and isolated database passed. Shared and published checks pending. |

## 3. Verified findings

[Deploy API](../../.github/workflows/deploy-api.yml) and [Deploy client](../../.github/workflows/deploy-client.yml) independently run on `main` pushes and manual dispatch. [Verify deploy](../../.github/workflows/verify-deploy.yml) runs tests, builds the Pages client and checks fallback files, and builds a Docker image without pushing. The [current deploy guide](../deploy.md) documents the build and publish folders and API origin. Confirm live app provisioning, schema exposure, and Cloud Run backend settings before release.

## 4. Units

| Unit                    | Destination                                                                                                                         | Build map                                                                                                                   | Required differences                                                                                                                                          | Acceptance checks | Owner          |
| ----------------------- | ----------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------- | -------------- |
| Runtime configuration   | [Environment example](../../.env.example), [deploy guide](../deploy.md), and [API workflow](../../.github/workflows/deploy-api.yml) | Extend current server environment injection and preserve Pages URL and base-path settings.                                  | Keep Yahoo and Supabase auth credentials and the encryption key backend-only. Document local and production callback registration.                            | A1, A2, A6        | Main           |
| Integrated verification | [PR verification workflow](../../.github/workflows/verify-deploy.yml) and this record                                               | Reuse workspace tests, Pages fallback assertion, and API Docker build.                                                      | Add evidence for public behavior with auth disabled, authorized Yahoo checks, and integrated diff review against A1–A6 and repository readability rules.      | A1–A6             | Main, reviewer |
| Backend-first rollout   | Existing Cloud Run and Pages workflows                                                                                              | Dispatch the API candidate from `feature/roster-analysis`, verify that backend, then merge to `main` for the Pages publish. | Require successful live A2–A5 checks, resolved review blockers, and explicit release approval before rollout. Smoke-test the published flow through sign-out. | A1–A6             | Main           |

## 5. Reuse and invention log

Reuse the existing Pages fallback, public API origin check, Docker build, Cloud Run workflow, and Pages publication. Add backend auth configuration because the workflows currently deploy the public CSV API. Choose the credential injection details within the current deployment and verify them before release approval.

## 6. Order and dependencies

### 4. Review release readiness and rollout

Release preparation consumed the implemented [workspace slice](2026-11-26-yahoo-roster-analysis-03-analysis-workspace.md). Local checks precede the shared migration and authorized comparisons. Verify the tagged candidate and obtain explicit release approval before production promotion and Pages publication.

## 7. Inventory

| Item                       | Source node or reference                                                             | How it changes                                                                                                                                                                                                                                                                                                                                                                                                                                                                 | Item-specific check                                                                |
| -------------------------- | ------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------- |
| Yahoo app configuration    | `YAHOO_CLIENT_ID`, `YAHOO_CLIENT_SECRET`, `YAHOO_REDIRECT_URI`, and `CLIENT_APP_URL` | Document and configure for the backend. Register https://mlmar.github.io/draft-duck/ as the production homepage and https://draft-duck-api-1008192569875.us-west1.run.app/auth/yahoo/callback as the production callback. Use `CLIENT_APP_URL=http://localhost:3000/` locally and a registered HTTPS callback that reaches local Fastify for a live local round trip. Set the client API origin to that same HTTPS host so the callback receives the API’s first-party cookie. | Yahoo registration, redirect, and Pages return.                                    |
| Auth storage configuration | `AUTH_TOKEN_ENCRYPTION_KEY`, `SUPABASE_URL`, and `SUPABASE_KEY`                      | Document and configure for the backend. Use the full output of `openssl rand -base64 32` for the encryption key.                                                                                                                                                                                                                                                                                                                                                               | Verify schema access and backend-only credential injection.                        |
| Client publish files       | `app/client/dist/client`                                                             | Continue publishing with `PUBLIC_BASE_PATH=/draft-duck/` and a public API origin.                                                                                                                                                                                                                                                                                                                                                                                              | Assert `404.html` and `_shell.html`; cold-open Team.                               |
| Public endpoints           | `/health`, `/players`, and `/rank`                                                   | Keep operating before and after cutover.                                                                                                                                                                                                                                                                                                                                                                                                                                       | Smoke-test without the OAuth or Supabase environment and on the release candidate. |

## 7a. Disposition matrix

| Legacy item                           | Disposition                                                     | Owner | Where documented                                     |
| ------------------------------------- | --------------------------------------------------------------- | ----- | ---------------------------------------------------- |
| GitHub Pages client and Cloud Run API | Preserve both hosts and publish backend-first for this cutover. | Main  | This record and [deploy guide](../deploy.md)         |
| Public CSV endpoints                  | Preserve signed-out access.                                     | Main  | [Project scope](2026-11-26-yahoo-roster-analysis.md) |

## 8. Decisions to confirm

| Decision                                            | Recommended default                                                                                  | Needed before        | Status                                                     |
| --------------------------------------------------- | ---------------------------------------------------------------------------------------------------- | -------------------- | ---------------------------------------------------------- |
| Backend and client order                            | Verify the backend candidate before merging to `main` for Pages.                                     | Release              | Confirmed in project plan                                  |
| Backend credential injection and candidate workflow | Ground the exact configuration, smoke targets, and rollback steps in the current deploy environment. | Slice implementation | Adopted for implementation. Final decision review pending. |
| Public rollout                                      | Require live A2–A5, an integrated review, resolved blocking findings, and explicit release approval. | Production release   | Pending                                                    |

## 9. Risks and escalation

Independent workflows can publish the client before its matching backend. Verify the feature-branch backend candidate first. Keep release on hold while required live evidence or user approval is pending. Keep credential values and private league data out of logs and records. Record actionable rollback steps in the grounded release plan.

## 10. Checks plan

- Main runs `npm test` including Fastify injection. Run `PUBLIC_BASE_PATH=/draft-duck/ PUBLIC_API_URL=https://example-run.app npm run build -w @draft-duck/client` and check `app/client/dist/client/404.html` and `_shell.html`. Build the API Docker image and smoke-test public endpoints without auth configuration.
- Main separately records authorized sign-in, team identity, all rosters, same-period season totals, current matchup, free-agent status, and waiver status. Inspect sign-out, storage, and whether Cloud Run's managed callback request logs retain Yahoo query values. Ground the required log handling before a live Cloud Run callback. [OAuth contract](2026-11-26-yahoo-roster-analysis-01-oauth-session.md)
- The fresh-context integrated reviewer receives A1–A6, the exact diff, and the workflow rubric. Record corrections and confirmation checks and obtain release approval.
- After backend candidate verification and Pages publish, main runs the published flow through sign-out and runs the workflow token report.

## 12. Outputs

Environment and deployment documentation, Cloud Run credential injection, test and smoke evidence, integrated review and release decision, verified backend and Pages publish, and the workflow token report.

## Implementation evidence and decisions

- Release configuration binds pinned backend secret references to Cloud Run only. The manual default deploys a no-traffic `yahoo-candidate` revision. The manual production target uses the approved production credentials and callback after release approval. The Pages publish job requires a healthy backend, a bearer challenge, and working CORS for protected requests and sign-out.
- Read-only release review found that the original health and session challenge checks could pass with the wrong browser origin. The added preflight checked successfully against the fixture's configured origin and rejected an unmatched origin. The deployment guide covers callback request-log exclusions and backend-first cutover and rollback.
- On 2026-11-29, `npm test` passed 121 core, 42 client, and 18 API cases. All three TypeScript checks, formatting, whitespace, the Pages build and identical shell/fallback, and the Linux AMD64 image build passed. Local container smoke verified public health, players, and rankings at `PORT=8080` with Yahoo configuration absent. Desktop and mobile Playwright passed with synthetic league data.
- Independent release review and the integrated review's initial finding were handled. The integrated review agent hit its usage limit before sending its full report. The main thread completed the combined diff and readability pass, including a TypeScript syntax scan for nested ternaries.
- Docker audit reported existing Fastify, fast-uri, source-map-js, Vite, and Zod advisories. The relevant locked versions are identical to the starting commit. The new recommendation route bounds request payload size. Dependency upgrades were outside this slice.
- The shared auth schema probe confirmed exposure and baseline column reads only. Authorized Yahoo consent, credited totals and matchup reconciliation, live free-agent and waiver checks including quotas, shared grants after migration, Cloud Run candidate dispatch, and the published flow are pending.

**Next action:** Review the aggregated decisions, then prepare the shared auth migration and provisioned Yahoo candidate for live checks. Production promotion and Pages publication follow live evidence and release approval.
