# Draft

**Deprecated.** Maintain existing links, saved profiles and ranking contracts. The [shared build editor](builds.md) and [Yahoo Team analysis](team.md) remain current.

## Purpose and entry

The public [Draft board](../../app/client/src/features/draft) opens at `/draft` after SPA hydration. Use the saved profile or a default. Validate assist and values in route search.

## Data flow and rules

`POST /rank` orders players using the saved basis. Raw display mode selects joined statistics without reranking. Filter original ranks after computing bounded picks. Draft slot, search, assistance and show-rest affect presentation. See the [ranking spec](../M2-ranking-engine.md) and [state rules](../architecture/state-management.md).

## Failure, testing and limitations

Verify cold entry, no saved build, blocked storage, ranking failure and retry. In a 12-team snake draft slot 7, confirm 7, 18 and 31. Search, switch raw mode and verify ranks. Do not open details on placeholder rows. On dismissal return focus to the trigger or settings. Source data is a fixed season.
