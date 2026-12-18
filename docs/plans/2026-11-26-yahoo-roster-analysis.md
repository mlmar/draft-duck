# Connect Draft Duck to Yahoo Fantasy and replace Team Lab

**Settings:** Approved plan specifies `gpt-6.2-sol`, high reasoning effort, and checkpoint mode for setup and OAuth. On 2026-11-29, the user authorized the main thread to orchestrate delegated implementation, adopt recommended defaults, and consolidate decisions for final review. The remaining work uses the review-workflow skill. Live validation and production approval still govern rollout.

**Repository:** `feature/roster-analysis` at `b67f4f7`, with a clean starting worktree verified on 2026-11-26. **Approved revision:** The attached plan `Connect Draft Duck to Yahoo Fantasy and replace Team Lab`, supplied for implementation on 2026-11-26. The records below carry it forward.

## 1. Objective and scope

Keep the quiz and the signed-out 2025–26 CSV draft board. After saving a profile, open `/team` and offer **Connect Yahoo** and **View draft board**. Replace manual Team Lab with a signed-in experience showing the user's team and the other rosters in the selected NBA head-to-head categories league, season category ranks, current matchup, and personalized add/drop recommendations. Users make transactions in Yahoo.

Fetch Yahoo league data on demand and keep it and league selection in memory. Persist auth records in the existing Supabase `draft_duck` schema and the quiz profile in its existing browser store. Host the client on GitHub Pages and Fastify on Cloud Run.

## 2. Acceptance criteria

| #   | Observable outcome                                                                                                                                        | Check method                                                                                             | Owner | Status                                                        |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------- | ----- | ------------------------------------------------------------- |
| A1  | The quiz saves the same profile and offers Yahoo connection and the draft board. The CSV board works signed out.                                          | Desktop and mobile walkthroughs with and without a saved profile, plus public API smoke tests.           | Main  | Passed locally                                                |
| A2  | Yahoo consent returns to `/team` and lists the user's NBA leagues. Live data requires a valid session. Denial and expiry offer retry.                     | Fastify injection, stub-browser walkthrough, and live Yahoo sign-in.                                     | Main  | Stub passed. Live pending.                                    |
| A3  | A supported league shows settings and every current roster and identifies the user's team. Unsupported formats and unauthorized keys have clear outcomes. | Fixtures and comparison with an authorized Yahoo league.                                                 | Main  | Fixtures passed. Live pending.                                |
| A4  | Season category ranks and current matchup match Yahoo-credited results, including ties, turnovers, and shooting percentages.                              | Calculation tests and live comparison with Yahoo Team Stats → Totals and the matchup.                    | Main  | Fixtures passed. Live reconciliation pending.                 |
| A5  | Both views return eligible pickup/drop pairs with rationale, material tradeoffs, and free-agent or waiver status.                                         | Compare the same player pool under different deficits and punts and check availability in a live league. | Main  | Roster-compatible fixtures passed. Live availability pending. |
| A6  | Sign-out invalidates the session. Durable data consists of auth records and quiz results. The manual roster key is cleared.                               | Inspect browser and Supabase state through sign-in, switching leagues, reloading, expiry, and sign-out.  | Main  | Browser and isolated database passed. Shared project pending. |

## 3. Verified findings

- Setup captured the pre-change quiz, manual Team Lab, and `dd.teamRoster` at `b67f4f7`. The current quiz still validates and saves `dd.draftProfile` and now opens the client-only Team route, which clears the legacy key. [Setup evidence](2026-11-26-yahoo-roster-analysis-00-setup.md) · [Quiz completion](https://github.com/mlmar/draft-duck/blob/796a251192588eebb8599167a862d72c65508782/app/client/src/components/onboard/onboard-quiz.tsx) · [Team route](../../app/client/src/routes/team.tsx)
- Fastify registers public `GET /health`, `GET /players`, and `POST /rank`. The current API and client workflows independently run on pushes to `main` or manual dispatch. The client publishes `app/client/dist/client` to GitHub Pages under `/draft-duck/`. [Fastify entry point](../../app/api/src/index.ts) · [API workflow](../../.github/workflows/deploy-api.yml) · [Client workflow](https://github.com/mlmar/draft-duck/blob/2f4ed61aca4c74c95148101b68cdd0755d1c9169/.github/workflows/deploy-client.yml)
- The approved plan records configured local Yahoo settings and existing Supabase auth tables. The `eli25` source confirms the shared server-client pattern using `SUPABASE_URL` and `SUPABASE_KEY` followed by schema selection. Verify the table definitions, live schema exposure, backend grants, and migration compatibility in the OAuth slice.
- Yahoo's authorized league views govern credited-stat acceptance. Treat provisioning and live season totals as pending. [Yahoo Fantasy API reference](https://sports.yahoo.com/developer/docs/)

## 4. Units

| Unit                  | Destination                                                          | Build map                                                                                                                                 | Required differences                                                                          | Acceptance checks                                   | Owner |
| --------------------- | -------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------- | --------------------------------------------------- | ----- |
| Plan records          | `docs/plans/`                                                        | Use the existing dated filename convention and link the project index from [Plans](README.md).                                            | Keep one authoritative record per slice and one shared handoff.                               | Setup coverage, links, and documentation-only diff. | Main  |
| OAuth and persistence | `app/api/src/yahoo/auth.ts` and `token-store.ts`                     | Register from the existing Fastify entry point. Follow the shared schema-scoped server-client pattern from `eli25`.                       | Add Yahoo consent, tab-bound handoff, encrypted credentials, and atomic refresh and sign-out. | A2, A6                                              | Main  |
| League data           | `app/api/src/yahoo/client.ts` and `routes.ts`                        | Follow Fastify's existing `safeParse` request handling. The provider client fetches Yahoo data and the routes authorize and normalize it. | Resolve Yahoo membership and expose league, season, and matchup reads.                        | A3, A4                                              | Main  |
| Analysis              | `app/core/src/league-analysis.ts` and Yahoo routes                   | Reuse `CAT_KEYS`, `profileWeight`, applicable stat helpers, and `draftProfileSchema`.                                                     | Rank credited results and score eligible Yahoo add/drop pairs.                                | A4, A5                                              | Main  |
| Connected workspace   | `/team`, `components/team/league-workspace.tsx`, and quiz completion | Compose `PageShell`, the fetch conventions in `lib/api.ts`, TanStack Query, and profile hydration.                                        | Replace manual editing with connect, roster, season, matchup, and retry states.               | A1–A6                                               | Main  |
| Runtime               | `.env.example`, `docs/deploy.md`, and the API deployment workflow    | Extend the existing Cloud Run and Pages deployment.                                                                                       | Inject backend credentials and verify the backend before Pages cutover.                       | A1, A2, A6                                          | Main  |

## 5. Reuse and invention log

Reuse the existing quiz, profile store, Team route, page shell, TanStack queries, Fastify registration, shared Supabase access pattern, and existing auth tables. The baseline API had no OAuth or token store, which slice 1 added. The CSV ranker and Team Lab consume historical player inputs, so Yahoo-credited team ranks and availability-aware swap scoring need a separate pure module. Record the reuse options considered for each new interface in its slice before approval.

## 6. Order and dependencies

### 0. Review durable plan setup

Setup v1 passed the baseline, coverage, relative-link, and documentation-only checks and received user acceptance on 2026-11-26. [Setup evidence](2026-11-26-yahoo-roster-analysis-00-setup.md)

### 1. Review OAuth, Supabase sessions, and stub picker

OAuth and session v1 passed the local API, isolated PostgreSQL, build, and stub browser checks. The user accepted it by authorizing the remaining implementation on 2026-11-29. [OAuth and session plan](2026-11-26-yahoo-roster-analysis-01-oauth-session.md)

### 2. Review authorized league data

Delegated provider normalization, route membership enforcement, and fixture validation. The live comparison remains a release condition. [League-data record](2026-11-26-yahoo-roster-analysis-02-league-data.md)

### 3. Review rankings, recommendations, and the Team workspace

Delegated core analysis and client work in parallel against a shared typed contract. The main thread integrates the slices and runs browser and combined checks. [Analysis and workspace record](2026-11-26-yahoo-roster-analysis-03-analysis-workspace.md)

### 4. Review release readiness and rollout

**Current handoff:** The remaining implementation passed local tests, TypeScript checks, Pages and Docker builds, and desktop and mobile fixture walkthroughs. Review the consolidated decisions below. The shared migration and grants, authorized Yahoo comparisons, and release approval remain ahead of rollout. [Release record](2026-11-26-yahoo-roster-analysis-04-release.md)

## 7. Inventory

| Item                                     | Source node or reference   | How it changes                                                               | Item-specific check |
| ---------------------------------------- | -------------------------- | ---------------------------------------------------------------------------- | ------------------- |
| `/onboard`                               | `finishQuiz()`             | Opens `/team` after saving the existing profile.                             | A1                  |
| `/team` and Team navigation              | Existing client-only route | Hosts Yahoo connection, league picker, roster, season, and matchup.          | A1–A6               |
| `/`, `/draft`, `/about`, `/how-it-works` | Public routes              | Preserve the CSV experience and public information.                          | A1                  |
| `/auth/yahoo/*`, `/yahoo/leagues*`       | Fastify                    | Add auth, league, comparison, and advice contracts.                          | A2–A6               |
| `/health`, `/players`, `/rank`           | Fastify                    | Preserve public contracts independently of Yahoo and Supabase configuration. | A1                  |

## 7a. Disposition matrix

| Legacy item                         | Disposition                                                        | Owner | Where documented                                                                    |
| ----------------------------------- | ------------------------------------------------------------------ | ----- | ----------------------------------------------------------------------------------- |
| `dd.draftProfile`                   | Preserve its schema and hydration.                                 | Main  | [Analysis and workspace](2026-11-26-yahoo-roster-analysis-03-analysis-workspace.md) |
| `dd.teamRoster` and manual Team Lab | Remove the editor and clear the key on Team entry.                 | Main  | [Analysis and workspace](2026-11-26-yahoo-roster-analysis-03-analysis-workspace.md) |
| Shared Umami script                 | Removed from the root document in slice 1 under OAuth v1 approval. | Main  | [OAuth and session](2026-11-26-yahoo-roster-analysis-01-oauth-session.md)           |
| Roster transactions                 | Remain user-initiated in Yahoo.                                    | Yahoo | This index                                                                          |

## 8. Decisions to confirm

| Decision            | Recommended default                                                                                 | Needed before | Status                                    |
| ------------------- | --------------------------------------------------------------------------------------------------- | ------------- | ----------------------------------------- |
| Hosting and session | GitHub Pages and Cloud Run with a tab-scoped bearer.                                                | OAuth         | Confirmed                                 |
| Persistence         | Existing Supabase credentials and `draft_duck` auth tables plus the existing browser profile store. | OAuth         | Confirmed. Verify live grants separately. |
| League format       | NBA head-to-head categories.                                                                        | League data   | Confirmed                                 |
| Module placement    | Yahoo backend module, pure core analysis, and existing Team route.                                  | Scaffolding   | Specified                                 |
| Slice execution     | Proceed with delegated implementation and review the recommended decisions together at the end.     | Each slice    | Confirmed                                 |

### Decisions for final review

- Use Yahoo’s signed-in NBA team list to authorize each league read. Keep archived leagues in the picker behind newer ones. Support each-category and one-win H2H categories formats. Report ambiguous team ownership and unsupported formats explicitly.
- Use Yahoo’s direct credited lines. Show missing coverage when the reported period conflicts or values are absent. Consider weekly season reconstruction only if it reconciles against the authorized Yahoo league’s Team Stats → Totals.
- Use Yahoo availability and roster-slot/drop constraints for candidate pairs. Return up to five positive per-game comparisons, normalized across the legal candidate pool, and show material drawbacks. Season targets use the bottom half of the full league, matchup targets use trailing categories, and quiz punts receive no scoring weight. The advice indicates roster compatibility. Draft Duck gives advice regardless of a manager’s remaining adds. Yahoo applies its rules when the manager makes a move. [Yahoo acquisition limits](https://help.yahoo.com/kb/fantasy-basketball/set-adjust-transaction-limits-tknproductsportsfantasyname-sln6981.html)
- Serve the existing neutral nine-category draft profile in memory for unsigned visitors without a saved build. Preserve the existing board display preferences. Keep all Yahoo league results and selection in memory, with only the quiz profile and tab-scoped Draft Duck session retained by their existing mechanisms.
- Use the existing infrastructure and Yahoo app. Verify one active league live and cover both supported scoring formats with fixtures. Hide any season or matchup view that cannot be verified. Pin backend Secret Manager references by version and preflight API health, bearer requirement, and Pages origin before publishing. Retain the approved release gate and backend-first rollback procedure.

## 9. Risks and escalation

- Yahoo Fantasy provisioning requires its own verification. Keep public rollout on hold pending live verification, any required view omissions, and explicit release approval.
- Bound Yahoo requests and surface throttling, outages, and gaps in credited results or recommendation inputs. Protect credentials from browser builds, logging, and plan records.
- Review and test the additive migration before a shared Supabase change. Present material changes to the relevant slice for approval. After two failed corrections for one blocker, record the cause, attempts, and next viable option.

## 10. Checks plan

- Main runs repository tests including the future Fastify injection suite, the Pages build with `/draft-duck/`, the fallback file checks, the API Docker build, and credential-free public API smoke tests.
- Main uses `playwright-cli` with Playwright's bundled browser and a separate profile for desktop and mobile, including a cold Team open under the Pages path.
- Main separately checks authorized Yahoo team identity, complete rosters, season totals, the matchup, one free agent, and one waiver player.
- The fresh-context reviewer receives the slice plan, criteria, exact diff command, and workflow rubric. Record findings, corrections, and confirmation checks. Repeat for the integrated release diff.

## 11. Standing preferences

Preserve the quiz and public CSV board. Use Yahoo-credited actuals, fetch Yahoo league data on demand, and leave transactions in Yahoo. Follow repository readability rules and the agreed review and evidence process. Carry feedback into the authoritative slice record, log superseded decisions and their rationale, and update affected records together. Record evidence by date, revision, environment, command or walkthrough, and outcome. Each handoff records the approved revision, status, pending evidence or feedback, and exact next action. Record decisions for final review under the 2026-11-29 orchestration authorization.

## 12. Outputs

Linked plan records, the connected Team workspace, Yahoo API and scoring modules, the Supabase auth migration, retirement of Team Lab, and deployment instructions. Final evidence includes the published smoke test and the workflow token report.
