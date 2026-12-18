# Draft Duck contributor instructions

## Start here

Inspect the branch, working tree and intended base first. Preserve unrelated work. Read [CONTRIBUTING.md](CONTRIBUTING.md) and the [architecture rules](docs/architecture/README.md) before changing code. These apply to every new feature and refactor.

## Required reading by task

| Task                 | Read                                                                                                        |
| -------------------- | ----------------------------------------------------------------------------------------------------------- |
| Feature or fix       | [Feature workflow](docs/engineering/feature-development.md), [current feature guides](docs/README.md)       |
| Client or storage    | [Client](docs/architecture/client.md), [state ownership](docs/architecture/state-management.md)             |
| Interface            | [Product](PRODUCT.md), [design](DESIGN.md), [design rules](.cursor/rules/design-aesthetic.mdc)              |
| Domain or analysis   | [Core](docs/architecture/core.md), [Team](docs/features/team.md), [builds](docs/features/builds.md)         |
| Legacy Draft ranking | [Core](docs/architecture/core.md), [ranking spec](docs/M2-ranking-engine.md)                                |
| HTTP or Yahoo        | [API](docs/architecture/api.md), [contracts](docs/architecture/contracts.md), [Team](docs/features/team.md) |
| Release              | [Deployment](docs/deploy.md)                                                                                |
| Verification and PR  | [Testing](docs/engineering/testing.md), [PR review](docs/engineering/pull-requests.md)                      |

## Architecture and validation

Identify the feature, layer, existing implementation and affected consumers. Define expected behavior and failure cases before editing. Keep feature internals private. Put business rules in core, external I/O in adapters, server state in feature queries and navigation in routes. Preserve storage, URL and HTTP contracts unless explicitly changing them.

- `app/client` is the TanStack Start React client. GitHub Pages serves the SPA at `/draft-duck/` and uses the generated `404.html` fallback. See [the deployment guide](docs/deploy.md).
- `app/api` serves protected Yahoo reads and legacy CSV-backed rankings through Fastify. The Yahoo adapter normalizes provider data, with request transport and sample selection in separate modules alongside it.
- `app/core` owns shared profile, Yahoo analysis and legacy ranking logic. Use `@draft-duck/core` in browser code and the Node-only `@draft-duck/core/csv` subpath for the CSV provider.
- Use Node 22 to match CI. Run `npm ci`, then `npm run check` for all three workspace typechecks and Prettier. Run `npm test` for the workspace tests. **Verify deploy** runs these checks before its production build and API image smoke test.
- Follow [DESIGN.md](DESIGN.md) and the [design rules](.cursor/rules/design-aesthetic.mdc) for UI changes.

## Code readability and maintainability

Write code that is easy for a human to understand, maintain, and debug. Prefer straightforward, explicit logic. Follow the project's language idioms, formatter, and lint rules.

### Code structure and formatting

- Use ternaries only for simple binary choices. Nested ternaries are prohibited.
- Reduce unnecessary nesting with guard clauses or early returns when they make the control flow clearer.
- Break difficult expressions and conditions into clear steps. Use descriptive intermediate names when they explain intent.
- Separate logical blocks with blank lines and expand dense expressions and data structures when it improves readability.
- Separate setup, actions, and assertion groups in tests. Keep assertions about the same outcome together.
- Add blank lines around conditional blocks when they distinguish surrounding steps. Keep connected `if` and `else` branches together.
- Extract helpers when they clarify a distinct responsibility or remove meaningful duplication.

### Comments

- Explain non-obvious intent, business rules, assumptions, decisions, and constraints. Skip comments that repeat the code.
- Explain the purpose and approach of significant functions and classes and the role of related blocks and derived values where helpful.
- In tests, explain meaningful phases. Preserve useful rationale, references, documentation, tooling directives, and license notices.
- Update comments affected by your changes. Leave unrelated comments alone.

### Before finishing

- Review the diff for readability and maintainability, including logical grouping, spacing, and comments. Preserve behavior and avoid unrelated cleanup.
- Run repository-required checks and validation appropriate to the final changes. Reuse valid results and report any checks you could not complete.

## Browser automation

Use `playwright-cli` for browser automation and load the `playwright-cli` skill before running browser commands. Use Playwright’s bundled browser and a separate profile. Do not use Google Chrome, the Codex Chrome integration, or desktop computer use to control Chrome.

## Documentation and pull requests

Update the owning feature guide with behavior changes and the relevant architecture guide with boundary changes. Historical plans are context only. Review the full base-to-head and working-tree diff against the [PR template](.github/pull_request_template.md), including ownership, dependencies and compatibility. Report exact checks, failures and gaps. Follow the [definition of done](CONTRIBUTING.md#definition-of-done). Never publish secrets or private Yahoo data.
