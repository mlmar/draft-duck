# Builds

## Choosing a build

Choose a preset on Home to save nine-category priorities immediately. Existing draft settings survive the change. For custom priorities or guided questions, [onboarding](onboarding.md) keeps edits local until save. Both paths open Team after a successful write.

Need gives a category more weight than Neutral. Punt gives it zero weight in Yahoo fit. Custom weights allow finer adjustments. These choices affect how Draft Duck evaluates the roster. Yahoo continues scoring every league category.

In [Team](team.md), previewing a different build leaves the saved profile unchanged until you apply it. The deprecated [Draft board](draft.md) can also edit the same profile.

## Entry points and ownership

The [build module](../../app/client/src/build) owns editing controls, conversion and persistence. Core validates DraftProfile. Pages own navigation and error copy.

## Data flow and contracts

Convert `BuildDraft` to a plain `DraftProfile`. The [store](../../app/client/src/build/persistence/draft-profile.ts) reads `dd.draftProfile` from local storage once after mount. The [schema](../../app/core/src/profile/schema.ts) supplies defaults for compatible older profiles. Invalid data is removed when possible. A blocked read leaves the original value untouched.

Persist only enabled category choices and draft settings. Guided answers and Yahoo identifiers never enter the saved profile. See [state ownership](../architecture/state-management.md).

## Verification and recovery

Reload legacy JSON, malformed JSON and blocked reads. Block a save and confirm the last saved build remains visible and local edits can be retried. Successful Home and onboarding saves open Team. Device-local storage has no account sync.
