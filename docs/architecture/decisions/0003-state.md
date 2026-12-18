# State ownership

## Status

Accepted

## Context

Saved builds, tab sessions and temporary scenarios have different lifetimes.

## Decision

Use Zustand for committed profiles, Query for server data, routes for search and local state for staged edits.

## Alternatives considered

A global store for all state complicates reset and expiry.

## Consequences

Navigation and remounts become part of the contract.

## Verification

Test blocked storage, refresh, league switches and expiry.
