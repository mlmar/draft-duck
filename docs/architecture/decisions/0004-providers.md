# Provider boundaries

## Status

Accepted

## Context

Yahoo responses require normalization and private authorization.

## Decision

Use request-scoped provider adapters and services behind Fastify.

## Alternatives considered

Parsing inside handlers duplicates provider rules.

## Consequences

Adapters need fixtures for malformed and partial responses.

## Verification

Inject authorized and rejected requests and verify transport cleanup.
