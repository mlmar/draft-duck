# Team analysis refinement

- **This week** shows directional credited gaps and descriptive closeness even with no saved build. Preferred and closest priorities appear separately. The comparison still uses the observed weekly spread, so sample size and outliers matter.
- **Roster** compares current Yahoo player rates with other measured rosters. Opportunities are ordered by distance to the peer median relative to the peer spread. **Season** continues to show credited totals and ranks, with a shortcut to the roster analysis.
- **Category strategy** shows how the closest preset and the preferred build interpret the same roster. **Compare builds** previews a preset's category priorities before **Save build**. Automatic player diagnostics are a separate follow-up.

## Verification

- Node 22.24.0 clean install, `npm run check`, and `npm test` passed. The suite passed 235 tests across core, client, and API. A fresh code review found no blocking issues.
- The production Pages build for `/draft-duck/` passed, and the published `404.html` matched `_shell.html`.
- Local Playwright WebKit against the synthetic Yahoo stub verified desktop and phone layouts, a cold Team entry, no saved build, close deficits with a saved punt, the Season-to-Roster shortcut and heading focus, preset preview and persistence, partial samples, roster mismatch and refresh recovery, manual swap and reset, league switching, and session expiry. The desktop analysis flows made no recommendation or per-player requests.

Live Yahoo reconciliation and release approval remain separate. The existing add/drop advice gate still applies. [Team analysis plan](../plans/2026-12-14-team-analysis-refinement.md) · [Yahoo release verification](../plans/2026-11-26-yahoo-roster-analysis-04-release.md)
