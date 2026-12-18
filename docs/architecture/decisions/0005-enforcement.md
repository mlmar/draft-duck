# Dependency enforcement

## Status

Accepted

## Context

Typechecking alone accepts misplaced imports.

## Decision

Check imports in CI and review business ownership independently.

## Alternatives considered

Documentation alone cannot detect dependency drift.

## Consequences

Boundary changes require corresponding checker tests.

## Verification

Run npm run check:architecture and the rule fixtures.
