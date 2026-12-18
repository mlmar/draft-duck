# Developing a feature

Describe the user problem, current behavior, intended outcome, exclusions and acceptance cases. Trace entry, data owner, failure and return before introducing state. For changes spanning workspaces, implement domain and contracts first, then adapters and services, then client requests, views and navigation. A local fix can stay local.

Under `app/client/src/features/<capability>/` start with the main component. Add `components/` for private views, `model/` for pure transformations, `api/` for requests and query options, and `hooks/` for lifecycle logic as needed. Group a large feature by sub-capability. Use a narrow entry point for multiple external consumers. Avoid empty directories and automatic barrels.

Use kebab-case files, PascalCase types and components, and use-prefixed React hooks. Name modules for their job. Colocate `*.test.ts` with the subject. Extract shared capabilities only when consumers need them. See [allowed dependencies](../architecture/README.md).

## Documentation and examples

Follow the [documentation ownership guide](../../CONTRIBUTING.md#keeping-documentation-current). Use the Yahoo example for current analysis work. The Draft examples illustrate maintenance of deprecated features.

- **Draft display preference.** Extend the Draft model and board controls. Decide whether the value belongs in the URL, tab or device. Retain a fallback for blocked storage. Test restoration and confirm unchanged POST /rank count, ranks and focus.
- **Ranking adjustment.** Update the [formula](../M2-ranking-engine.md) and core ranking module. Specify expected changes in contributions and ordering. Test ties, three modes and missing joined players. Compare injected rank responses and the board. Leave offline candidates out of production.
- **Yahoo league comparison.** Define evidence and missing-data rules in core. Reuse existing normalized samples where possible. Add authorized service reads only for missing inputs. Bind the Team query to league and statistical basis. Test 401, unsupported leagues, partial samples, refresh and switching leagues with the stub.

Update affected guides. Use the [verification matrix](testing.md) and [review guide](pull-requests.md).
