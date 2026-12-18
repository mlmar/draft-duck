# Rank credited results and replace Team Lab with the Yahoo workspace

**Revision:** Seeded from the approved 2026-11-26 [project plan](2026-11-26-yahoo-roster-analysis.md). **Status:** Implemented under the 2026-11-29 orchestration authorization. Live advice availability is pending.

## 1. Objective and scope

Show the user's roster, all current league rosters, season category ranks, and the current matchup in the Team workspace. Use the saved quiz profile and Yahoo availability to recommend eligible add/drop pairs. Keep the 2025–26 CSV draft board accessible signed out and leave transactions in Yahoo.

## 2. Acceptance criteria

| #   | Observable outcome                                                                                                                         | Check method                                                                                            | Owner | Status                                                        |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------- | ----- | ------------------------------------------------------------- |
| A1  | Quiz completion saves the existing profile and opens Team with **Connect Yahoo** and **View draft board**. The CSV board works signed out. | Desktop and mobile walkthroughs with and without a profile and credential-free public API smoke checks. | Main  | Passed locally                                                |
| A2  | Connect, league selection, retry, and expiry work from Team.                                                                               | Desktop and mobile walkthroughs with the established auth and league routes.                            | Main  | Stub passed. Live pending.                                    |
| A3  | The selected settings and complete rosters show the user's team and clear unsupported or unauthorized states.                              | Browser walkthroughs backed by slice 2 fixture and live evidence.                                       | Main  | Fixtures passed. Live pending.                                |
| A4  | Season category ranks and matchup comparisons reflect credited values, direction, ties, and shooting percentages.                          | Calculation tests and Yahoo comparisons carried forward from slice 2.                                   | Main  | Fixtures and calculations passed. Live pending.               |
| A5  | Both views suggest eligible pickups and drops with a rationale, material tradeoffs, and availability.                                      | Controlled deficits and punts, input coverage and eligibility fixtures, and live availability checks.   | Main  | Fixtures passed. Live availability pending.                   |
| A6  | Sign-out and expiry clear Yahoo results. Team entry clears the legacy roster key while the quiz profile stays durable.                     | Browser and Supabase inspection across sign-in, league switching, reload, expiry, and sign-out.         | Main  | Browser and isolated database passed. Shared project pending. |

## 3. Verified findings

- The [Team route](../../app/client/src/routes/team.tsx) uses a wide `PageShell` and is client-only. The [quiz completion](https://github.com/mlmar/draft-duck/blob/796a251192588eebb8599167a862d72c65508782/app/client/src/components/onboard/onboard-quiz.tsx) validates and writes the profile before navigating. The [draft board](https://github.com/mlmar/draft-duck/blob/796a251192588eebb8599167a862d72c65508782/app/client/src/components/draft/draft-board.tsx) uses TanStack Query, and the [client API](https://github.com/mlmar/draft-duck/blob/4e79a86a6107a76266b6ca2a01f2daf2cc663121/app/client/src/lib/api.ts) owns fetch calls.
- Core defines [`CAT_KEYS`](../../app/core/src/types.ts) and [`profileWeight` and `draftProfileSchema`](https://github.com/mlmar/draft-duck/blob/40502bcbf278fc227f3be9bfb0fb0ecfa9d330de/app/core/src/profile.ts). The CSV-based [Team Lab analysis](https://github.com/mlmar/draft-duck/blob/3a717a4d9bfb55001c4da7a1ee86ecd992f03763/app/core/src/team-lab.ts) uses a historical player universe.
- Ground the final UI states in the approved auth and [league-data](2026-11-26-yahoo-roster-analysis-02-league-data.md) contracts. Confirm the Yahoo branding asset and link before adding attribution. [Yahoo Fantasy attribution requirements](https://sports.yahoo.com/developer/)

## 4. Units

| Unit                          | Destination                                                                                                                                                 | Build map                                                                                                                                                                                        | Required differences                                                                                                                                                                                                                                                                                                       | Acceptance checks | Owner |
| ----------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------- | ----- |
| Credited rankings and matchup | `app/core/src/league-analysis.ts`                                                                                                                           | Reuse `CAT_KEYS`, applicable stat helpers, and normalized credited payloads from slice 2.                                                                                                        | Rank by league direction, assign shared competition ranks on ties, and treat turnovers as lower-is-better. Compare the current matchup with Yahoo-credited values.                                                                                                                                                         | A4                | Main  |
| Add/drop advice               | Core analysis and `POST /yahoo/leagues/:leagueKey/recommendations`                                                                                          | Validate `{ view, profile }` with Fastify's existing pattern and `draftProfileSchema`. Use `profileWeight`, league eligibility and roster constraints, and paginated free-agent and waiver data. | Compare current-season per-game production for eligible drops and pickups, target bottom-half ranks or currently trailing categories, and zero punts. Use shooting makes and attempts, omit unusable inputs from scoring, and return positive swaps that improve a target along with changes, tradeoffs, and availability. | A4–A5             | Main  |
| Connected workspace           | `components/team/league-workspace.tsx` and [Team route](../../app/client/src/routes/team.tsx)                                                               | Reuse `PageShell`, `lib/api.ts` conventions, TanStack Query, profile hydration, and the stub picker path. This workspace owns selected league, view, and presentation.                           | Render connection, picker, roster, season, matchup, advice, and retry. Prompt users without a profile to take the quiz for personalized advice. Display the official Yahoo logo and linked attribution on live views.                                                                                                      | A1–A6             | Main  |
| Quiz and legacy retirement    | [Quiz](https://github.com/mlmar/draft-duck/blob/796a251192588eebb8599167a862d72c65508782/app/client/src/components/onboard/onboard-quiz.tsx) and Team entry | Reuse `finishQuiz()` validation and the existing profile store.                                                                                                                                  | Open Team after save, offer the draft board, retire manual Team Lab, clear `dd.teamRoster` on entry, and clear in-memory Yahoo results on sign-out or expiry.                                                                                                                                                              | A1, A6            | Main  |

## 5. Reuse and invention log

Reuse category keys, quiz weights, existing percentage helpers where their inputs match, and existing client shell and query patterns. The CSV ranker and Team Lab use historical player comparisons and have no credited season totals, league deficits, or current waiver eligibility. Pure league analysis needs explicit credited-stat and player input contracts. Ground the exact request, result, and UI state interfaces before slice approval.

## 6. Order and dependencies

### 3. Review rankings, recommendations, and the Team workspace

The workspace consumes the shared league contract and the accepted OAuth handoff. Core and client work ran concurrently. Local browser checks cover the quiz handoff, the signed-out board, and session cleanup.

## 7. Inventory

| Item                      | Source node or reference          | How it changes                                                                                     | Item-specific check |
| ------------------------- | --------------------------------- | -------------------------------------------------------------------------------------------------- | ------------------- |
| Team rosters and settings | League details                    | Show the user's team and all current rosters in the selected supported league.                     | A3                  |
| Season                    | Credited season payload           | Show category ranks, ties, and explicit unavailable coverage.                                      | A4                  |
| Matchup                   | Credited scoreboard               | Show the current opponent and category values.                                                     | A4                  |
| Recommendation views      | Season ranks and matchup deficits | Show eligible positive pickup/drop pairs with rationale, tradeoffs, and availability in each view. | A5                  |
| Quiz and public board     | `/onboard`, `/team`, and `/draft` | Finish on Team after saving. Keep an explicit path to the signed-out draft board.                  | A1                  |
| Connected state           | Auth bearer and in-memory results | Clear Yahoo results on sign-out or expiry. Keep league selection in memory.                        | A6                  |

## 7a. Disposition matrix

| Legacy item                                   | Disposition                                              | Owner | Where documented                                                          |
| --------------------------------------------- | -------------------------------------------------------- | ----- | ------------------------------------------------------------------------- |
| Quiz steps, validation, and `dd.draftProfile` | Preserve the schema and hydration.                       | Main  | This record                                                               |
| Manual editor and `dd.teamRoster`             | Retire the editor and clear the local key on Team entry. | Main  | This record                                                               |
| Root Umami script                             | Removed in slice 1 to protect the handoff.               | Main  | [OAuth and session](2026-11-26-yahoo-roster-analysis-01-oauth-session.md) |
| Roster transactions                           | Leave with Yahoo.                                        | Yahoo | [Project scope](2026-11-26-yahoo-roster-analysis.md)                      |

## 8. Decisions to confirm

| Decision                    | Recommended default                                                                                                    | Needed before        | Status                                                     |
| --------------------------- | ---------------------------------------------------------------------------------------------------------------------- | -------------------- | ---------------------------------------------------------- |
| Category targets            | Bottom-half season categories or categories currently trailing in the matchup.                                         | Analysis             | Confirmed in project plan                                  |
| Preference weights          | Use the saved quiz profile and zero punts.                                                                             | Recommendations      | Confirmed in project plan                                  |
| Scoring and display details | Derive exact coverage, scoring, response shape, roster constraints, and responsive layout from the approved contracts. | Slice implementation | Adopted for implementation. Final decision review pending. |

## 9. Risks and escalation

Handle missing credited or player inputs explicitly. Verify waiver/free-agent status and roster eligibility with Yahoo. Treat projected per-game changes as recommendation inputs and keep them distinct from credited results shown in the views. Pending live availability evidence blocks rollout.

## 10. Checks plan

- Main runs calculation tests for competition ranks, ties, turnovers, percentages, incomplete coverage, and the same player pool under different deficits and punts. Verify eligible drops and pickups and material tradeoffs in both views.
- Main uses `playwright-cli` for desktop and mobile quiz, Team, and CSV board walkthroughs, including no saved profile, cold Team open, switching, reload, retry, sign-out, and expiry.
- Main inspects browser and Supabase storage and verifies a live free agent and waiver player when provisioned. The fresh-context reviewer receives the exact diff and criteria.

## 12. Outputs

Core league analysis, the recommendations route, the Yahoo Team workspace, quiz handoff, legacy cleanup, attribution, and evidence for the release review.

## Implementation evidence and decisions

- Team retains the accepted OAuth handoff and replaces manual roster editing with a league selector, all current rosters, credited ranks and matchup results, and separately requested advice for each view. The quiz saves through the same validation and storage path and opens Team. Public visitors use the existing neutral draft profile without a write on entry. The old manual roster key is cleared on Team entry.
- Pure analysis uses competition ranks, exact ties, Yahoo scoring direction, bottom-half season targets, and trailing matchup targets. Weighted gains and losses use root-mean-square scaling across eligible pairs, explicit punts score zero, and recommendation text includes material drawbacks. Counting comparisons use player per-game rates. Shooting comparisons reconstruct the roster ratio from per-game makes and attempts and omit unavailable samples.
- The integrated reviewer found that Yahoo acquisition quotas can block a roster-compatible move. The workspace now explains that Yahoo applies acquisition limits and waiver rules. The final decision keeps advice independent of remaining adds. Verify free-agent and waiver status with authorized Yahoo before release.
- The official Yahoo Fantasy wordmark is stored unchanged with the client, and the displayed attribution links to Yahoo Fantasy. [Yahoo attribution requirements](https://sports.yahoo.com/developer/)

- The 2026-11-29 desktop Playwright walkthrough used the final Pages build and OAuth stub through the real league handlers. It verified the Pages fallback, signed-out default board, saved quiz, all rosters, branded attribution, category ranks, a tied matchup category, both advice views, league switching and reload, unsupported format, and revoked bearer. Mobile WebKit verified consent, roster, matchup, quiz prompt, sign-out, and no viewport overflow.
- A second mobile walkthrough saved the quiz, loaded advice, and revoked the fixture session before a protected league read. The expiry state cleared the bearer and league data, preserved the quiz profile, and showed the no-leagues state after reconnecting to the empty-league account.
- The prior Pages SPA fallback also leaves Home marked as the current navigation item on a cold Team load. The new Team route, content, and actions still resolve. Shared navigation hydration was outside this slice.

**Next action:** Review the aggregated choices and complete live availability verification before rollout.
