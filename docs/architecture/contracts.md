# Contracts

Use the [API inventory](../00-product-and-stack.md) and [Team](../features/team.md). Define shared payload types and schemas in core. Parse untrusted inputs at the boundary. Validate response envelopes and critical discriminants before using data. Exercise large payloads with producer fixtures and consumer checks. Keep private failures free of raw upstream content.

For a contract change, inventory all consumers, including scripts and deployed clients. Decide defaults for older inputs, test old and new forms and document rollout order. Deploy additive API support before clients require it. Preserve status codes and field-level validation paths. If breaking compatibility is intentional, document migration and rollback before removal.

Before retiring endpoints check callers, documentation, integration owners and at least 90 days of sanitized traffic including relevant season activity. Missing evidence leaves the endpoint supported.
