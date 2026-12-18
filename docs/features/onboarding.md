# Onboarding

## Purpose and entry

The [onboarding feature](../../app/client/src/features/onboarding) lets a manager choose priorities or answer guided questions. The route validates build and start. A guided start wins over a build. Otherwise use the requested custom or named build, then the saved profile, then return home.

## Data flow and rules

Snapshot the saved profile on entry. Core selects questions and resolves answers. The local walk owns its seed, question IDs and answers. An empty question set falls back to Balanced. Back undoes the latest answer or returns home. Save through [build persistence](builds.md) before navigating to Team.

## Failure, testing and limitations

Exercise custom, named and guided paths. Verify stale answers are ignored, backtracking clears the snapped preset and a failed write leaves edits visible. Reload discards unsaved progress.
