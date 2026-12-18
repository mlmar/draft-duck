# Builds

## Purpose and user workflows

Home saves a nine-category preset while retaining saved draft settings. Onboarding edits locally. Draft and Team can apply edits. A Team comparison stays hypothetical until applied.

## Entry points and ownership

The [build module](../../app/client/src/build) owns editing controls, conversion and persistence. Core validates DraftProfile. Pages own navigation and error copy.

## Data flow and contracts

BuildDraft converts to a plain profile. Persist only enabled category choices and draft settings. Guided answers and Yahoo identifiers never enter the saved profile. See [state ownership](../architecture/state-management.md).

## Failure, testing and limitations

Reload legacy JSON, malformed JSON and blocked reads. Block a save and confirm the last saved build remains visible and local edits can be retried. Successful Home and onboarding saves open Team. Device-local storage has no account sync.
