# State ownership

Choose the shortest lifetime that meets the feature’s needs. Use URL search for shareable choices, session storage for same-tab reloads, local storage for device preferences and component state for disposable edits. Keep private credentials out of URLs and persistent storage.

| Input                       | Owner             | Restore and reset                                                                                           |
| --------------------------- | ----------------- | ----------------------------------------------------------------------------------------------------------- |
| Draft assist and values     | Route search      | Validate URL on entry. Replace history without resetting scroll.                                            |
| Board selection and display | Draft preferences | Board view uses session storage, raw statistics use local storage. Blocked access falls back in memory.     |
| Saved build                 | Build persistence | Hydrate once after mount. Validate plain JSON under `dd.draftProfile`. Publish only after storage succeeds. |
| Editor and guided answers   | Local component   | Snapshot on entry, discard unsaved edits on exit.                                                           |
| Rankings and Yahoo results  | TanStack Query    | Key rankings by profile. Bind private reads to session lifetime and selected league.                        |
| Yahoo session and league    | Team connection   | Restore from this tab. A successful handoff replaces prior selection and queries.                           |
| Selected scoring weeks      | Team workspace    | Matchup and Season keep separate temporary selections. League changes and leaving Team reset both.          |
| Scenario and samples        | Team workspace    | Only compare a matching snapshot. Reset on snapshot replacement or league change.                           |

Derive values from their owner. Avoid duplicate stores and effects that copy query results. Pass cancellation signals through private reads. Test remount, failed restoration and switching inputs, including which input wins. See [Team](../features/team.md).
