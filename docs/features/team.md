# Team

## Purpose and entry

The [Team workspace](../../app/client/src/features/team) provides read-only Yahoo NBA head-to-head category analysis. /team waits for profile hydration and removes the retired manual roster key if possible. Your Build uses the profile saved on this device and takes precedence over inferred league defaults. Inferred settings stay unsaved.

## Data flow, contracts and state

Exchange the Yahoo return ticket with the tab claim after removing the fragment. A successful exchange resets private queries and selection. Otherwise restore a valid unexpired tab session. Prefer a remembered league still in the list, then a unique current league when all season flags are known. Otherwise show the picker.

Fetch authorized details before comparisons. Accept a Team Lab snapshot only when team, season, roster and positions match. Refresh details before samples. Switching leagues remounts the workspace and retains the view. Leaving Team and returning restores the tab session and league, starting on Roster. Scenario replacements remain hypothetical. Closing resets edits. Reuse samples only within the accepted snapshot.

Category strategy shows league rank and the gap between current roster rates and the other teams’ median. Click anywhere on a category row or use its button with Enter or Space to see both rates and sample coverage. The Your Build column shows priorities and recommendations only when a profile is saved. Best fit stays in the build summary. Compare builds previews other presets. During swaps, Roster opportunities shows the separate rate comparison.

Category strategy and This week show signed gaps from the manager’s perspective. Positive is favorable, even for turnovers. A shooting gap of +3% means three percentage points. A dash means the comparison is unavailable. Roster gaps and player arrows treat rounding noise in calculated averages and medians as a tie.

This week uses the Season gradient for matchup gaps. Green indicates a lead and rose a deficit. Intensity reflects the gap as a share of the weekly league range. Bold totals identify the leader even when the range is unavailable. Ties and unmeasured gaps stay unshaded.

Your roster shows up to three categories where a player beats the roster rate. Green up arrows mark strengths in saved categories weighted above neutral. These come first, followed by other strengths in display order. Rose down arrows mark every measured priority where the player performs worse than the roster. Fewer turnovers count as better. Without saved priorities, only plain strengths appear. Scenario rows use the replacement samples and recalculated roster rates. After a replacement, search closes and focus moves to the swap comparison, which opens in a drawer below 768px.

## Failure, testing and limitations

Use the [stub](../engineering/testing.md) to verify declined consent, expired handoff, unknown season, unsupported formats, partial coverage and switching leagues during refresh. A 401 resets the session. Other league errors preserve the picker. Sign out and confirm private results disappear. Advice stays disabled in production. Retain recommendations and roster-build endpoints pending [usage verification](../architecture/contracts.md).
