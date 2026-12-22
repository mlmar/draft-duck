# Product and stack

Managers choose category priorities and use [Team](features/team.md) to compare their current roster with their Yahoo league. The saved build contains no Yahoo identifiers or credentials. The deprecated Draft board still reads this profile.

## Ownership

| Workspace    | Responsibilities                                                                                       | Boundary                                                                                                                         |
| ------------ | ------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------- |
| `app/client` | TanStack Start routes, React views, TanStack Query requests, Zustand profile state and browser storage | Import browser-safe domain code from `@draft-duck/core`. Keep view preferences separate from ranking inputs.                     |
| `app/api`    | Fastify HTTP, startup data loading, OAuth, Supabase session storage and Yahoo requests                 | Validate external inputs. Authorize league access before returning private data. Import CSV support from `@draft-duck/core/csv`. |
| `app/core`   | Profile validation, ranking, draft order and Yahoo category analysis                                   | Keep scoring independent of HTTP and browser state. The Node-only CSV provider implements `PlayerStatsProvider`.                 |

The [client build](../app/client/vite.config.ts) prerenders home, the legacy About redirect, How it works and onboarding. GitHub Pages serves the app at `/draft-duck/`. Direct visits to `/draft` and `/team` use the SPA shell copied to `404.html`. The initial React tree must match that shell before adding route-specific navigation.

## Build lifecycle

Choosing a preset on home saves it and opens Team. Custom builds and guided questions go through `/onboard`. Saving there also opens Team. Draft can open independently with a default build.

The [profile store](../app/client/src/build/persistence/draft-profile.ts) reads plain JSON from `localStorage` under `dd.draftProfile` once after mount. The [shared schema](../app/core/src/profile/schema.ts) supplies legacy defaults. Invalid saved data is discarded when possible. A blocked read leaves storage untouched. A failed edit keeps the previous build visible and lets the caller offer a retry.

## Team data flow

1. **Save a build.** Home or onboarding converts the editor state into a validated profile. Only a successful write updates subscribers and opens Team. Team waits for hydration before selecting saved or inferred settings.
2. **Load a league.** The Yahoo callback returns a one-time ticket. The client removes it from the URL and exchanges it with the initiating tab’s claim. The API validates the session and league membership before reading private data. The provider normalizes Yahoo responses for core analysis.
3. **Test a swap.** The workspace checks the roster snapshot before using player samples. Core recalculates rates and ranks with the replacement. Closing the scenario discards the edits without changing the Yahoo roster.

## Public API

Health remains current. The player and ranking endpoints support the deprecated [Draft board](features/draft.md).

| Method | Path       | Contract                                                                                                    |
| ------ | ---------- | ----------------------------------------------------------------------------------------------------------- |
| GET    | `/health`  | Returns `{ ok: true }`.                                                                                     |
| GET    | `/players` | Returns the filtered per-game universe in `players`.                                                        |
| POST   | `/rank`    | Accepts `{ profile }` and returns `{ players }`. Invalid profiles produce HTTP 400 with field-level issues. |

The API loads the three 2025–26 views from `app/data` once at startup. Restart it after replacing CSVs. `CSV_PATH` overrides only the per-game file. Each view uses the Basketball-Reference `Player-additional` identifier to join players across modes.

The [ranker](M2-ranking-engine.md) scores each view independently. The saved ranking basis selects board order. The display preference can show another view’s raw stats without reranking. Draft slot, search and grouping operate on the original ranks. Historical seasons support [offline experiments](experiments/ranking/README.md).

## Yahoo workspace

The browser keeps the Yahoo session and league selection in the current tab. Fastify handles `/auth/yahoo/*` and protected `/yahoo/leagues` reads. The [adapter](../app/api/src/yahoo/provider/client.ts) normalizes provider data, [transport](../app/api/src/yahoo/provider/transport.ts) owns timeouts and retries, and [sample collection](../app/api/src/yahoo/provider/player-samples.ts) chooses a common statistical basis for comparisons.

Team supports NBA head-to-head category leagues. Roster changes are hypothetical. Production disables add/drop recommendations. See the [deployment guide](deploy.md) for optional Yahoo and Supabase configuration.

### Scoring weeks

League details can include a `weeks` array of completed scoring weeks. An empty array means the calendar is available but no week has finished. If the field is absent, the client keeps the default views and skips the series request.

These protected GET routes share the prefix `/yahoo/leagues/:leagueKey`. An explicit `week` must be a single completed week from the league calendar. Invalid, repeated or unavailable week values return HTTP 400 with `INVALID_WEEK`.

| Route      | Without `week`                             | With `?week=3`                                  |
| ---------- | ------------------------------------------ | ----------------------------------------------- |
| `/matchup` | Yahoo’s default scoreboard                 | Week 3 matchup and league rankings              |
| `/season`  | Yahoo’s season totals                      | Cumulative totals and rankings through Week 3   |
| `/series`  | Earlier meetings with the default opponent | Meetings with the Week 3 opponent before Week 3 |

A verified series returns `meetings` and `categories`, each with wins, losses and ties. A first meeting has zero counts. An unverifiable record returns JSON `null`. A failed series request leaves the matchup available. See [Team](features/team.md#matchup-and-season) for scoring and [contracts](architecture/contracts.md) for rollout and caching.

## Change standards

- Change shared contracts in core first. Exercise an affected consumer and a failure or compatibility case. Preserve legacy profiles and document any migration.
- When changing ranking math, check order, exact contributions and cross-mode joins. Keep historical experiment records intact. Reproduce reports in an isolated copy and compare results separately from runtime and source hashes.
- Keep private responses out of caches and logs. Test Yahoo behavior with fixtures, including provider failures.
- Update this overview for ownership or workflow changes, the ranking spec for scoring changes and the deployment guide for environment changes. Dated plans and milestone descriptions retain historical decisions.
- Follow the [contributor checks](README.md#contributor-checks). For shell or persistence changes, also cold-open the built routes under the Pages base path and check the console for hydration errors.
