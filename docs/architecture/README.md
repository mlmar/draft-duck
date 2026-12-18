# Architecture

Draft Duck is a feature-oriented modular monolith with a shared functional core. The Pages SPA and Cloud Run API deploy separately. They meet over HTTP and share domain code through npm workspace exports. Use the [current product overview](../00-product-and-stack.md) for workflows and the [decisions](decisions/README.md) for rationale.

| Owner                         | May depend on                               | Keep out                           |
| ----------------------------- | ------------------------------------------- | ---------------------------------- |
| Client routes and composition | Features, build, shared UI, core            | Provider calls and calculations    |
| Client feature                | Its internals, build, shared, core          | Other feature internals and routes |
| Build editor and persistence  | Build internals, shared, core               | Feature-specific steps             |
| Shared client code            | Shared code, browser-safe core              | Features and application state     |
| API routes                    | Services, request contracts, HTTP utilities | Scoring and provider parsing       |
| API services                  | Core and adapters                           | HTTP response handling             |
| Adapters                      | Provider dependencies and core contracts    | Routes and UI                      |
| Core domain                   | Pure domain modules, configuration and Zod  | Apps, browser storage, Node I/O    |

The Node-only CSV entry is an explicit adapter exception. Use package exports across workspaces. Keep models independent of rendering, avoid cycles and expose only the entry points consumers need. Compose sibling features at the route or extract their genuinely common responsibility.

Read [client placement](client.md), [state lifetimes](state-management.md), [API layers](api.md), [core](core.md) and [contracts](contracts.md). Run `npm run check:architecture` to check imports. Reviewers verify semantic ownership and compatibility separately.
