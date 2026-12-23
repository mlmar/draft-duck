# Team

## Purpose and entry

The [Team workspace](../../app/client/src/features/team) provides read-only Yahoo NBA head-to-head category analysis. `/team` waits for profile hydration and removes the retired manual roster key if possible. Your Build uses the profile saved on this device and takes precedence over inferred league defaults. Inferred settings stay unsaved.

## Connection and league selection

Exchange the Yahoo return ticket with the tab claim after removing the fragment. A successful exchange resets private queries and selection. Otherwise restore a valid unexpired tab session. Prefer a remembered league still in the list, then a unique current league when all season flags are known. Otherwise show the picker.

The [connection](../../app/client/src/features/team/connection) owns the tab session. The [API](../architecture/api.md) authorizes league access. The [workspace](../../app/client/src/features/team/workspace) owns the active view and temporary edits. Fetch authorized details before comparisons. Accept a Team Lab snapshot only when team, season, roster and positions match. Refresh details before samples. Switching leagues remounts the workspace and retains the view. Leaving Team and returning restores the tab session and league, starting on Roster. Scenario replacements remain hypothetical. Closing resets edits. Reuse samples only within the accepted snapshot.

## Roster and build comparison

Roster uses the season rates of players on current rosters. A trade can change those rates without changing past Yahoo results. [Core](../../app/core/src/league/roster.ts) excludes partial opposing rosters from the median benchmark.

Current roster rankings show league rank and the gap between current roster rates and the other teams’ median. Click anywhere on a category row or use its button with Enter or Space to see both rates and sample coverage. The Your Build column shows priorities and recommendations only when a profile is saved. Best fit stays in the build summary. During swaps, Roster opportunities shows the separate rate comparison.

Current roster rankings and Matchup show signed gaps from the manager’s perspective. Positive is favorable, even for turnovers. A shooting gap of +3% means three percentage points. A dash means the comparison is unavailable. Roster gaps and player arrows treat rounding noise in calculated averages and medians as a tie.

[Roster fit](../../app/core/src/league/fit.ts) averages league percentiles using positive category weights. A weighted category with no percentile or fewer than two measured teams makes fit unavailable. Incomplete peer or player coverage can produce a partial score. Compare builds previews alternatives. Applying one updates the [saved build](builds.md).

## Matchup and Season

Each view remembers its own week until you switch leagues or leave Team. Matchup starts on Current week. Season starts on Season to date. Earlier weeks are available when Yahoo supplies the league calendar. Roster always uses the current players. Add/drop advice is live only.

Season series counts prior meetings with that opponent in the same league season, followed by combined category results. Records show wins and losses with ties appended when present. A verified first meeting shows 0-0. The opening scoreboard must agree with the league calendar. Missing history is distinct from a verified first meeting. Before scoring starts, dashes mark missing values. Recorded zeros remain visible.

Finished leagues include the final completed week. Historical Season sums credited weekly counts through the selected week and excludes unfinished pairings. Shooting percentages use combined makes and attempts. A confirmed bye carries earlier totals forward only for the idle team, even when another pairing has not finished. Missing weeks, missing attempts and unsupported ratios can leave totals incomplete. Rankings use teams with measured totals.

Season ranks Yahoo season totals among teams with available results for each category. Matchup compares the two teams in the selected week. Measuring the league range requires at least four teams including both opponents.

Yahoo’s category decisions determine the scheduled opponent’s score in both Matchup and the weekly league table. Other opponents use comparisons of reported totals. A gap that conflicts with an official decision keeps its numeric value without a directional label or shading.

Matchup uses the Season gradient for matchup gaps. Green indicates a lead and rose a deficit. Intensity reflects the gap as a share of the weekly league range. Bold totals identify the leader even when the range is unavailable. Ties and unmeasured gaps stay unshaded.

## Player impact and scenarios

Your roster shows up to three categories where a player beats the roster rate. Green up arrows mark strengths in saved categories weighted above neutral. These come first, followed by other strengths in display order. Rose down arrows mark every measured priority where the player performs worse than the roster. Fewer turnovers count as better. Without saved priorities, only plain strengths appear. Scenario rows use the replacement samples and recalculated roster rates. After a replacement, search closes and focus moves to the swap comparison, which opens in a drawer below 768px.

Choose **Test a swap** to preview a replacement. The search drawer shows the name of the player being replaced above the search field. Compare fit changes only when both scores cover the same categories and teams. Reset to remove replacements or close the scenario to return to the actual roster. No transaction is sent to Yahoo.

## Verification and recovery

With the [local stub](../engineering/testing.md), choose Week 1 in Matchup and Through Week 3 in Season. Return to Matchup and verify both records show 0-0. Return to Season and verify 45 points. Fail the series request and confirm weekly totals remain visible. Restore the request and use Refresh to recover the record. Switch leagues or reload the tab and confirm both views return to their defaults.

Use the [stub](../engineering/testing.md) to verify declined consent, expired handoff, unknown season, unsupported formats, partial coverage and switching leagues during refresh. A 401 resets the session. Other league errors preserve the picker. Sign out and confirm private results disappear. The server defaults `addDropEnabled` to false. Production disables add/drop advice even though test fixtures can enable it. Retain recommendations and roster-build endpoints pending [usage verification](../architecture/contracts.md).
