# Functional core

[Core source](../../app/core/src) owns profile validation and tuners, draft order, ranking, league calculations and shared contracts. Pass plain inputs to deterministic functions. Keep feature presentation, persistence and provider parsing outside the domain.

Export consumed symbols explicitly from the root. Import internal modules directly inside core to avoid cycles. CSV uses the Node-only subpath. Keep research evaluators outside the production graph. When moving hashed sources, update the runners and reproduce results in an isolated copy. Preserve the frozen reports.

For [Team](../features/team.md), follow the [league modules](../../app/core/src/league) from normalized inputs through rates, percentiles and fit. Test incomplete samples, direction of improvement and comparable peer sets.

Before changing deprecated Draft scoring, read the [ranking spec](../M2-ranking-engine.md). Test exact contributions, ties, missing values, mode joins and affected consumers. Preserve the distinct treatment of legacy punt intensities in ranking and Yahoo.
