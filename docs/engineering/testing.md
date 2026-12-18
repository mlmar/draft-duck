# Verification

Use Node 22.22.1 or later in 22.x. From the root run `npm ci`, `npm run check`, `npm test` and `git diff --check`. Check includes TypeScript, Prettier, architecture and current documentation links. Focus a workspace with `npm test -w @draft-duck/core`, substituting client or api. Confirm moved suites are still discovered.

| Change     | Additional evidence                                                                                                                                                                                                                                                                                                    |
| ---------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Domain     | Deterministic fixtures, boundary values, missing data, consuming workflow                                                                                                                                                                                                                                              |
| API        | Fastify injection, invalid inputs, error and success contracts, no private response leakage                                                                                                                                                                                                                            |
| Yahoo      | Fixture failures and [local stub](../../app/api/test/yahoo-stub-server.ts). Run `node --import tsx app/api/test/yahoo-stub-server.ts` instead of the API for Pages QA. Use http://localhost:3000/draft-duck/ for the client and http://127.0.0.1:3300 for the API so the callback cookie returns to its original host. |
| Client     | Desktop, narrow viewport, keyboard, reload and failure recovery. Load the playwright-cli skill before automation. Use a separate profile and bundled browser.                                                                                                                                                          |
| Deployment | Follow [Verify deploy](../../.github/workflows/verify-deploy.yml) for Pages build, fallback comparison and Docker smoke without Yahoo.                                                                                                                                                                                 |

## Pages and public guidance

For [How it works](../../app/client/src/routes/how-it-works.tsx), compare the prerendered text with Team labels and fixtures. Test the Yahoo data link, keyboard disclosure controls and the primary action before and after saving a build. Check the legacy About redirect and narrow-screen overflow.

For Pages QA run `PUBLIC_BASE_PATH=/draft-duck/ PUBLIC_API_URL=http://127.0.0.1:3300 npm run build -w @draft-duck/client`. Compare `app/client/dist/client/_shell.html` and `404.html` with cmp. Serve the output under the base path with the 404 fallback. Cold-open Draft and Team and inspect hydration errors. Report live-provider and deployment verification separately.
