# Yahoo roster analysis

## Intent of the changes

Give managers a view of how their current Yahoo roster fits their saved punt build, how their matchup is going, and which roster moves might help. Docker Compose provides a repeatable local setup with optional HTTPS for Yahoo consent. [Draft PR #31](https://github.com/mlmar/draft-duck/pull/31)

## What did not change

The public draft board uses the local CSV. Every Yahoo league stat comes from Yahoo’s API. Yahoo manages roster moves, waiver rules, and acquisition limits. Production rollout requires live verification and release approval. [Deployment guide](../deploy.md#cutover-and-rollback)

## Tradeoffs

- The roster overlay uses current-season Yahoo player rates, compared with other current rosters in the same league. Counting stats are averaged across sampled roster players so empty slots alone cannot improve turnovers. FG% and FT% use makes and attempts. The comparison uses starters and bench players with usable samples and reports coverage gaps.
- Team Lab's shared bar track aligns saved weights of 0, 1, and 3 with the left edge, midpoint, and right edge. The actual series shows its own league percentile. Tied ranks share a midpoint percentile. The season heatmap uses the same percentile logic on Yahoo credited totals.
- Add/drop defaults to disabled in the API and UI. After Yahoo confirms the scope in writing, the planned advice will rank compatible swaps by their effect on the saved punt build and appear on Rosters.

## High-level overview of the current implementation

The Yahoo adapter accepts indexed roster, scoreboard, and stat resources and checks the reported scoring period. The roster chart loads separately from the roster table. Season ranks show a standalone All teams section with the manager's row first and red, gray, and green category shading. The matchup shows a manager-first category wins–losses–ties score in both supported scoring formats, with leading cells highlighted and missing outcomes reported separately.

The roster chart joins the league's current roster slots to request-local batches of up to ten Yahoo player keys. It accepts explicitly labeled season averages, or same-season totals with GP if Yahoo averages lack usable inputs. Requests have bounded retries and back off within the shared deadline. When a batch is unavailable, other samples can still contribute. The older advice flow remains available to synthetic tests while the app's advice gate is off.

## Surfaces touched

- `/team` roster chart, category results, league comparison, and advice. [Workspace](https://github.com/mlmar/draft-duck/blob/dcd60f7c01b78afc085312c70cd8d98a4b31713c/app/client/src/components/team/league-workspace.tsx) · [Chart](https://github.com/mlmar/draft-duck/blob/5df850d318ea5c42ba1bd3026680e5fead984ecd/app/client/src/components/team/roster-build-chart.tsx) · [Results and advice](https://github.com/mlmar/draft-duck/blob/dcd60f7c01b78afc085312c70cd8d98a4b31713c/app/client/src/components/team/league-results.tsx)
- Authenticated Yahoo reads and shared scoring. [Fastify routes](https://github.com/mlmar/draft-duck/blob/40502bcbf278fc227f3be9bfb0fb0ecfa9d330de/app/api/src/yahoo/routes.ts) · [Yahoo adapter](https://github.com/mlmar/draft-duck/blob/40502bcbf278fc227f3be9bfb0fb0ecfa9d330de/app/api/src/yahoo/client.ts) · [Core analysis](https://github.com/mlmar/draft-duck/blob/cb4b3d77eca533e84b4f3f0a8110d1d27b01008c/app/core/src/league-analysis.ts)

## User-visible vs contract

- `GET /yahoo/leagues/:leagueKey/roster-build` returns a `0–100` percentile or `null` by Yahoo stat ID, plus coverage. League details expose `addDropEnabled`. The recommendations endpoint returns `404 YAHOO_ADVICE_DISABLED` while the gate is off. [Shared types](https://github.com/mlmar/draft-duck/blob/9e6cf6913dd778024303ec616d89199a003272d2/app/core/src/league-data.ts)
- The browser saves the build under `dd.draftProfile`. Yahoo responses stay in the active view and clear when it closes, or on sign-out or expiry.

## Known gaps

- The manager deferred the live probe. The season-average response shape, shooting units, usable batch size, and opponent coverage still need authenticated confirmation. Ten keys is the provisional batch size used in synthetic tests.
- Raw Yahoo statistics logging was removed. The approved recreation of the local API container cleared its previous stdout log, and the replacement log had zero entries from the removed instrumentation.
- Shared Supabase migration and grants, transaction quota behavior, production rollout, and published browser smoke are pending. [Release checks](../deploy.md#cutover-and-rollback)

## How to verify

1. Run `docker compose build` and `docker compose up` from the root. Vite uses `3000` and Fastify uses `3300`. The `yahoo` profile adds HTTPS on `3443` with callback `https://localhost:3443/auth/yahoo/callback`. [Local setup](../../README.md#run-locally) · [HTTPS configuration](../deploy.md#local-yahoo-https-with-docker)
2. For synthetic sign-in, run `YAHOO_STUB_PORT=3333 CLIENT_APP_URL=http://localhost:3033 node --import tsx app/api/test/yahoo-stub-server.ts` and `CLIENT_PORT=3033 PUBLIC_API_URL=http://127.0.0.1:3333 PUBLIC_BASE_PATH=/ npm run dev:client`. Open `http://localhost:3033/team`. Browser automation uses the `playwright-cli` skill, Playwright's bundled browser, and a separate profile.
3. The staged roster change passed 208 workspace tests, TypeScript for all three workspaces, formatting, the Pages build and fallback file check, and a production-image smoke for health, players, and ranking. Synthetic desktop and mobile WebKit checks covered the loading and coverage states, all three views, the disabled advice panel, and sign-out. The existing draft PR verification predates these local checks. [Verify deploy](https://github.com/mlmar/draft-duck/actions/runs/47040964113)
4. Fresh-context review confirmed the fix for a concurrent batch retry that could have ignored an updated `Retry-After`. The regression fixture verifies that the chart keeps partial results when the updated cooldown exceeds its deadline.

## Next steps

Use an authenticated local session to compare season rates and shooting volume for the manager and an opponent before asking for roster release approval. Keep player values and identifiers out of the probe record. Verify waiver and free-agent availability for punt-build advice after Yahoo confirms that use.

## Reference docs

- [Yahoo roster analysis plan](../plans/2026-11-26-yahoo-roster-analysis.md)
- [Yahoo analysis and workspace notes](../plans/2026-11-26-yahoo-roster-analysis-03-analysis-workspace.md)
- [Deployment guide](../deploy.md)
- [Draft PR #31](https://github.com/mlmar/draft-duck/pull/31)
