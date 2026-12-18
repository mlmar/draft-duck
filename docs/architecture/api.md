# Fastify API

[API source](../../app/api/src) separates process startup, application composition, routes, services and provider adapters. Keep socket binding in the entry point so tests can inject requests. Register scoped hooks for private response headers and sanitized failures.

Legacy public rankings load three CSV views once at startup. Keep `CSV_PATH` limited to per-game data. Auth owns one-time handoff, credential protection, expiry and refresh leases. League routes validate input and delegate to a request-scoped service. Authorize membership before private reads. Transport owns request deadlines, retries, throttling and cleanup. Normalize Yahoo collections in the provider before scoring in core.

Never log tokens, handoff URLs, payloads or league identifiers. Use fixtures for failures and the [stub](../../app/api/test/yahoo-stub-server.ts) for browser verification. See [contracts](contracts.md) and [deployment](../deploy.md).
