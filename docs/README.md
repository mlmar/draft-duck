# Draft Duck documentation

Start with the [product overview](../README.md) or the [system overview and API inventory](00-product-and-stack.md). For a manager's explanation, read [How it works](https://mlmar.github.io/draft-duck/how-it-works).

## Current product

| Task                                                   | Guide                                               |
| ------------------------------------------------------ | --------------------------------------------------- |
| Understand the audience and interface                  | [Product](../PRODUCT.md) and [design](../DESIGN.md) |
| Change priorities or saved profiles                    | [Builds](features/builds.md)                        |
| Trace preset, custom and guided entry                  | [Onboarding](features/onboarding.md)                |
| Understand Yahoo access, category comparisons or swaps | [Team](features/team.md)                            |

## Engineering and operations

- Start with [Contributing](../CONTRIBUTING.md), [agent instructions](../AGENTS.md) and the [feature workflow](engineering/feature-development.md).
- Locate owners in [architecture](architecture/README.md), check [state lifetimes](architecture/state-management.md) and review [decisions](architecture/decisions/README.md).
- Follow [deployment](deploy.md) for environment setup, Yahoo configuration, production verification and rollback.

## Contributor checks

Use Node 22.22.1 or later in 22.x. Run `npm ci`, `npm run check` and `npm test` from the root. See [testing](engineering/testing.md) for the Yahoo stub and Pages QA, then use the [PR review guide](engineering/pull-requests.md).

## Deprecated functionality

The [Draft board](features/draft.md) and [personalized ranking engine](M2-ranking-engine.md) remain available for compatibility. Use these references when maintaining existing consumers. Builds and Yahoo roster analysis remain current.

## History and research

- [Plans](plans/README.md) record proposals and implementation phases. [Changes](changes/README.md) describe work at a point in time.
- Historical milestones cover [foundation](M1-foundation.md), [onboarding](M3-onboarding.md), [Draft](M4-draft-assistant.md) and [extensibility](M5-extensibility.md). M2 remains the technical ranking reference above.
- [Ranking and minutes experiments](experiments/ranking/README.md) preserve the research protocols, results and limits of the evidence.

Use current feature guides for shipped behavior and architecture decisions for rationale. If a guide disagrees with code or tests, reproduce the case and reconcile the discrepancy. A plan alone does not establish release status.
