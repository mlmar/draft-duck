# Onboarding

## Purpose and entry

The [onboarding feature](../../app/client/src/features/onboarding) lets a manager choose priorities or answer guided questions. Choosing a preset directly on Home bypasses this route. For `/onboard`, the route validates `build` and `start` before selecting an entry path.

1. A guided start (`start=not-sure`) takes precedence over a requested build.
2. Otherwise open the requested custom or named build.
3. Fall back to the saved profile. If there is no starting point, return home.

## Data flow and rules

The editor snapshots the saved profile on entry. Core selects questions and resolves answers. The local walk owns its seed, question IDs and answers. An empty question set falls back to Balanced. Back undoes the latest answer or returns home. Save through [build persistence](builds.md) before navigating to Team.

## Verification and recovery

Exercise custom, named and guided paths. Verify stale answers are ignored, backtracking clears the snapped preset and a failed write leaves edits visible. Reload discards unsaved progress.
