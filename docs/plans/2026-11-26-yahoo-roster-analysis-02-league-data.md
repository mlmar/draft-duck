# Load authorized Yahoo league data and credited category results

**Revision:** Seeded from the approved 2026-11-26 [project plan](2026-11-26-yahoo-roster-analysis.md). **Status:** Implemented under the 2026-11-29 orchestration authorization. Live comparisons pending.

## 1. Objective and scope

Read the user's NBA leagues, selected league settings, every team's current roster, Yahoo-credited season totals, and the current matchup. Establish membership and identify the user's team via Yahoo on each league-specific request. Support NBA head-to-head categories.

## 2. Acceptance criteria

| #   | Observable outcome                                                                                                                   | Check method                                                                    | Owner | Status                                        |
| --- | ------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------- | ----- | --------------------------------------------- |
| A2  | The authorized user's NBA leagues are available through a valid Draft Duck session.                                                  | Fastify injection, stub and live league discovery.                              | Main  | Stub passed. Live pending.                    |
| A3  | The selected league includes settings and all team rosters, with reliable ownership and clear unsupported and unauthorized outcomes. | Fixtures and comparison with an authorized Yahoo league.                        | Main  | Fixtures passed. Live pending.                |
| A4  | Season totals and matchup lines preserve Yahoo-credited results, including shooting makes and attempts when needed.                  | Fixtures and comparison with Yahoo Team Stats → Totals and the current matchup. | Main  | Fixtures passed. Live reconciliation pending. |

## 3. Verified findings

The approved plan identifies Yahoo's signed-in user discovery, league settings, rosters, team stats, current scoreboards, and availability as the upstream sources. Yahoo league views govern credited-stat acceptance. The [Fastify entry point](../../app/api/src/index.ts) uses `safeParse` to validate public ranking requests. Recheck the auth contract after the [OAuth slice](2026-11-26-yahoo-roster-analysis-01-oauth-session.md). Provider provisioning and credited season totals are pending. [Yahoo Fantasy API reference](https://sports.yahoo.com/developer/docs/)

## 4. Units

| Unit                         | Destination                                    | Build map                                                                                                                                                                                                | Required differences                                                                                                                      | Acceptance checks | Owner |
| ---------------------------- | ---------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- | ----------------- | ----- |
| Provider reads               | `app/api/src/yahoo/client.ts`                  | Extend the authorized Yahoo provider boundary established in OAuth. Follow Yahoo's signed-in-user lookup and league, team, and scoreboard resources.                                                     | Bound requests and keep results in memory. Preserve credited category values and enough metadata to distinguish missing results.          | A2–A4             | Main  |
| Fastify league routes        | `app/api/src/yahoo/routes.ts`                  | Add `GET /yahoo/leagues`, `GET /yahoo/leagues/:leagueKey`, and its `/season` and `/matchup` subpaths. Validate inputs with the established `safeParse` pattern and authenticate through the prior slice. | Resolve membership per league-specific request and distinguish unauthorized, unsupported, missing results, and upstream errors.           | A2–A4             | Main  |
| Season source reconciliation | Yahoo client and authorized league walkthrough | Compare provider season team stats to Yahoo Team Stats → Totals for the same scoring period. Evaluate weekly credited lines if totals differ.                                                            | Use a weekly aggregation only after reconciliation, combining makes and attempts for percentages. Report unavailable coverage explicitly. | A4                | Main  |

## 5. Reuse and invention log

Reuse OAuth's authenticated provider boundary and the public API's request validation pattern. The CSV provider works on fixed historical player inputs. A Yahoo client and normalized league responses are needed to preserve ownership, scoring direction, and credited coverage.

## 6. Order and dependencies

### 2. Review authorized league data

The accepted OAuth contract guards all new routes. Fixture tests verify identity, ownership, credited values, and error mapping. Compare with an authorized Yahoo league during release verification.

## 7. Inventory

| Item                                | Source node or reference                         | How it changes                                                         | Item-specific check                                               |
| ----------------------------------- | ------------------------------------------------ | ---------------------------------------------------------------------- | ----------------------------------------------------------------- |
| NBA league discovery and membership | Yahoo signed-in-user lookup                      | Use Yahoo keys to list leagues and identify the user's team.           | Fixture identity, unauthorized keys, and live league comparison.  |
| Settings and rosters                | Yahoo league and team resources                  | Normalize scoring direction and the complete current rosters.          | NBA H2H categories, unsupported formats, and complete rosters.    |
| Season totals                       | Yahoo team stats and conditional weekly fallback | Keep credited values, period and coverage.                             | Same-period totals, makes and attempts, and unavailable coverage. |
| Current matchup                     | Yahoo scoreboard                                 | Normalize the user's matchup and both teams' credited category values. | Current matchup, missing lines, and upstream errors.              |

## 7a. Disposition matrix

| Legacy item         | Disposition                   | Owner | Where documented                                     |
| ------------------- | ----------------------------- | ----- | ---------------------------------------------------- |
| Public CSV provider | Preserve for the draft board. | Main  | [Project scope](2026-11-26-yahoo-roster-analysis.md) |
| Credited statistics | Yahoo is the source of truth. | Yahoo | This record                                          |

## 8. Decisions to confirm

| Decision                         | Recommended default                                                                      | Needed before        | Status                                                     |
| -------------------------------- | ---------------------------------------------------------------------------------------- | -------------------- | ---------------------------------------------------------- |
| Supported format                 | NBA head-to-head categories.                                                             | Route implementation | Confirmed in project plan                                  |
| Credited season source           | Use a source that reconciles with Yahoo Team Stats → Totals for the same period.         | A4 live acceptance   | Pending live evidence                                      |
| Route response and retry details | Ground normalized contracts and upstream error mapping against OAuth and Yahoo fixtures. | Slice implementation | Adopted for implementation. Final decision review pending. |

## 9. Risks and escalation

Yahoo availability, rate limits, and provisioning can delay read evidence. Verify membership through signed-in-user discovery and surface unsupported formats and missing results explicitly. Leave unresolved season coverage unavailable and preserve fixture progress.

## 10. Checks plan

- Main runs Fastify injection tests and Yahoo fixtures for session requirements, membership, ownership, rosters, unsupported formats, credited lines, missing results, and upstream errors.
- Main checks team identity, each roster, same-period season totals, and the current matchup against an authorized Yahoo league. Record fixture and live evidence separately.
- A fresh-context reviewer uses A2–A4 and the exact diff. Resolve blocking findings and obtain slice acceptance.

## 12. Outputs

Authorized league and credited-stat routes, normalized payloads for the [analysis and workspace slice](2026-11-26-yahoo-roster-analysis-03-analysis-workspace.md), fixtures, and separate live evidence.

## Implementation evidence and decisions

- The guarded Fastify routes discover the signed-in user's NBA leagues and verify their own team before every league-specific read. Use league settings and complete current rosters, season team stats, and the current scoreboard. Reject duplicate or wrong-league teams and ambiguous ownership. Mark values from an unexpected scoring period unavailable. Distinguish missing results from upstream errors.
- The shared core contract keeps Yahoo stat IDs, names, directions, nullable credited values, and optional credited shooting volume. Availability scans cover free agents and waivers independently, with up to 36 25-player pages per pool and a 25-second provider read deadline per route. An incomplete capped scan stays visible as incomplete coverage.
- The 2026-11-29 read-only Supabase probe returned HTTP 200 for the existing columns in both auth tables under the shared service credential and column-missing responses for the additive fields. This confirms exposure and baseline read access. The additive migration and shared grants are still pending. Synthetic Yahoo fixtures remain the source for local stats and availability evidence.

**Next action:** Reconcile consent, identity, full rosters, season totals, and matchup with the authorized Yahoo league in the release sequence.
