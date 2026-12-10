# Draft Duck contributor instructions

## Architecture and validation

- `app/client` is the TanStack Start React client. GitHub Pages serves the SPA at `/draft-duck/` and uses the generated `404.html` fallback. See [the deployment guide](docs/deploy.md).
- `app/api` serves public CSV-backed rankings and protected Yahoo reads through Fastify. The Yahoo adapter normalizes provider data, with request transport and sample selection in separate modules alongside it.
- `app/core` owns shared ranking, profile, and Yahoo analysis logic. Use `@draft-duck/core` in browser code and the Node-only `@draft-duck/core/csv` subpath for the CSV provider.
- Use Node 22 to match CI. Run `npm ci`, then `npm run check` for all three workspace typechecks, Prettier, and the nested ternary check. Run `npm test` for the workspace tests. **Verify deploy** runs these checks before its production build and API image smoke test.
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
