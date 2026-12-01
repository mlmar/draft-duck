# Deploy the draft helper

GitHub Pages serves the client, and Cloud Run serves Fastify. The CSV board works without a Yahoo connection. Team uses the same API origin for Yahoo consent and authorized league reads.

```text
https://mlmar.github.io/draft-duck/  →  Cloud Run /rank, /auth/yahoo/*, and /yahoo/leagues*
```

## Local vs production

| Variable            | Local                   | Production                              |
| ------------------- | ----------------------- | --------------------------------------- |
| `PUBLIC_BASE_PATH`  | `/`                     | `/draft-duck/` (Pages project path)     |
| `PUBLIC_API_URL`    | `http://localhost:3300` | Cloud Run origin, no trailing slash     |
| `CLIENT_ORIGIN`     | `http://localhost:3000` | `https://mlmar.github.io`               |
| `API_PORT` / `PORT` | `API_PORT=3300`         | Cloud Run injects `PORT` (usually 8080) |
| `HOST`              | `127.0.0.1` (default)   | image sets `HOST=0.0.0.0`               |
| `CSV_PATH`          | default `app/data/` CSV | same path inside the image              |

For local development, see [the Docker and native startup commands](../README.md#run-locally). Copy [`.env.example`](../.env.example) to `.env` if you need to configure the stack.

## Yahoo and Supabase configuration

Use a Yahoo Developer Network app with Fantasy Sports Read access. Register the production homepage and callback shown below. Yahoo approves Fantasy Sports access separately from basic OAuth registration. [Yahoo access application](https://sports.yahoo.com/developer/access/)

| Backend setting                          | Purpose                                                                                                                                                                       |
| ---------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `CLIENT_APP_URL`                         | Full client base URL with trailing slash. Locally use `http://localhost:3000/`. Production uses `https://mlmar.github.io/draft-duck/`. Its origin must match `CLIENT_ORIGIN`. |
| `YAHOO_REDIRECT_URI`                     | The exact registered HTTPS callback. Production uses `https://draft-duck-api-1008192569875.us-west1.run.app/auth/yahoo/callback`.                                             |
| `YAHOO_CLIENT_ID`, `YAHOO_CLIENT_SECRET` | Credentials for the Yahoo app that owns the callback.                                                                                                                         |
| `AUTH_TOKEN_ENCRYPTION_KEY`              | Full base64 output of `openssl rand -base64 32`. Use the same version across revisions that read the same auth records.                                                       |
| `SUPABASE_URL`, `SUPABASE_KEY`           | The existing Supabase project URL and a backend service-role credential.                                                                                                      |

For local live consent, use the [Docker HTTPS profile](#local-yahoo-https-with-docker) if Yahoo accepts your localhost callback. A registered HTTPS tunnel that reaches local Fastify also works. Set local `PUBLIC_API_URL` to the API's HTTPS origin and `YAHOO_REDIRECT_URI` to that origin plus `/auth/yahoo/callback`. Both the initial navigation and the callback need the same API host because the callback cookie is host-only. Keep `CLIENT_APP_URL` and `CLIENT_ORIGIN` on localhost.

Compare the existing Supabase table definitions with the auth migration's baseline fixture. Apply the [additive migration](../supabase/migrations/20261126120000_yahoo_session_handoff.sql) after checking compatibility, expose the `draft_duck` schema through the Data API, and confirm the migration's service-role-only table and RPC grants. Use the staging or local isolated check before testing against the shared project. [Supabase custom schemas](https://supabase.com/docs/guides/api/using-custom-schemas)

### Local Yahoo HTTPS with Docker

In Yahoo Developer Network, add `https://localhost:3443/auth/yahoo/callback` to your app's redirect URIs alongside the Cloud Run callback. Use [mkcert](https://github.com/FiloSottile/mkcert) to create and trust a localhost certificate. The certificate and key live outside the checkout.

```sh
mkcert -install
mkdir -p "$HOME/.config/draft-duck/tls"
mkcert -cert-file "$HOME/.config/draft-duck/tls/localhost.pem" \
    -key-file "$HOME/.config/draft-duck/tls/localhost-key.pem" localhost
```

Add these settings to the root `.env` along with the Yahoo and Supabase credentials above. Make sure port `3443` is free.

```dotenv
COMPOSE_PROFILES=yahoo
PUBLIC_API_URL=https://localhost:3443
YAHOO_REDIRECT_URI=https://localhost:3443/auth/yahoo/callback
CLIENT_ORIGIN=http://localhost:3000
CLIENT_APP_URL=http://localhost:3000/
```

Run `docker compose build`, then `docker compose up`. Open `http://localhost:3000/team` and select **Connect Yahoo**. To return to the HTTP-only stack, stop Compose with `Ctrl+C`, remove `COMPOSE_PROFILES=yahoo`, set `PUBLIC_API_URL=http://localhost:3300`, and run `docker compose up` again.

## Do not regress

These locks are why the first public deploy works. Do not loosen them to "make CI nicer."

| Lock                                                                                                                                                 | Why                                                                                                                                                           |
| ---------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Local API binds `127.0.0.1` unless `HOST` is set. The Dockerfile sets `HOST=0.0.0.0`.                                                                | Cloud Run needs all interfaces. `npm run dev:api` must not sit on the LAN.                                                                                    |
| `404.html` is copied only from `dist/client/_shell.html` into that same folder.                                                                      | `deploy-client` publishes `app/client/dist/client`. A hit in `dist/` or `.output/` would exit 0 and Pages would still 404 `/draft`.                           |
| Production `PUBLIC_API_URL` is `https://`, no trailing slash, not loopback, origin only.                                                             | The client concatenates `${API_URL}/rank`. Localhost or a slash ships a dead board. Checked by `assert-public-api-url.mjs`.                                   |
| Vite `base` has a trailing slash. Router `basepath` does not (`undefined` for `/`).                                                                  | `base-path.test.ts`. A missing leading slash is prefixed so the base is never relative.                                                                       |
| Deploy workflows trigger on `push` to `main` plus `workflow_dispatch`. Not `pull_request` closed.                                                    | Closed-PR runs get a read-only GHA cache. `cache-to: type=gha` can fail the job before Cloud Run updates.                                                     |
| PRs run [verify-deploy.yml](../.github/workflows/verify-deploy.yml) (`npm test`, Pages client build, `404.html` present, Docker build with no push). | PR verification does not deploy. A broken image or missing shell must fail the PR.                                                                            |
| Cloud Run `--max-instances=3`, `--memory=512Mi`, `--timeout=60`.                                                                                     | `--allow-unauthenticated` stays. CORS is not access control. Max instances is the cost cap. Bump memory to `1Gi` only if boot OOM or the startup probe fails. |
| Image `npm ci` uses `--ignore-scripts`, drops `node_modules/vite`, then `node node_modules/esbuild/install.js`. `HUSKY=0`.                           | Full lockfile still sees client Vite. Its esbuild 0.25 fights tsx's 0.28. `npm rebuild esbuild` walks both and dies. Do not switch back to rebuild.           |

`npm test` runs core, client, and Fastify injection tests.

## GitHub Actions

```text
PR to main          → verify-deploy (tests, builds, credential-free API smoke)
push to main        → deploy-api and deploy-client
Deploy API dispatch → existing Cloud Run service and Yahoo app
```

A closed-unmerged PR does nothing. A push to `main` deploys. First client deploy still needs `PUBLIC_API_URL` set after Cloud Run exists. If that variable is missing, the client job fails on purpose. Set it, then dispatch **Deploy client** (or push again).

| Workflow                                                                        | What it does                                                                                     |
| ------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| [`.github/workflows/verify-deploy.yml`](../.github/workflows/verify-deploy.yml) | PR gate: tests, Pages client build, assert `404.html`, Docker build no push                      |
| [`.github/workflows/deploy-api.yml`](../.github/workflows/deploy-api.yml)       | Docker build, push `draft-duck-api:$GITHUB_SHA` to Artifact Registry, `deploy-cloudrun` that SHA |
| [`.github/workflows/deploy-client.yml`](../.github/workflows/deploy-client.yml) | Check `PUBLIC_API_URL`, `vite build` with Pages base, copy shell to `404.html`, peaceiris        |

Deploy and verify the production API before publishing the new Pages client. The client workflow checks API health, expects a session challenge from the Yahoo league endpoint, and verifies CORS for protected reads and sign-out from Pages. For initial Pages setup, select `build/client` and `/` in the repository's Pages settings.

### Repository variables

[Settings → Secrets and variables → Actions → Variables](https://github.com/mlmar/draft-duck/settings/variables/actions). Not secrets. Not a GitHub Environment.

| Name                  | Example                                                                                  |
| --------------------- | ---------------------------------------------------------------------------------------- |
| `GCP_PROJECT_ID`      | your project id string                                                                   |
| `GCP_REGION`          | same region as the Artifact Registry repo                                                |
| `GCP_AR_REPOSITORY`   | Docker repo id                                                                           |
| `CLOUD_RUN_SERVICE`   | `draft-duck-api`                                                                         |
| `WIF_PROVIDER`        | `projects/PROJECT_NUMBER/locations/global/workloadIdentityPools/github/providers/github` |
| `WIF_SERVICE_ACCOUNT` | `github-deployer@PROJECT_ID.iam.gserviceaccount.com`                                     |
| `PUBLIC_API_URL`      | set after the first Cloud Run URL exists                                                 |

`WIF_PROVIDER` is the **provider** resource name. No `iam.googleapis.com/` prefix. The pool path alone is not enough. `PUBLIC_API_URL` must pass [assert-public-api-url.mjs](../app/client/scripts/assert-public-api-url.mjs).

In the existing Google Cloud project, store the backend values in Secret Manager and grant the Cloud Run runtime service account Secret Accessor on those secrets. The GitHub variables below hold Secret Manager references in `NAME:VERSION` format, with an explicit numeric version. [Cloud Run secret configuration](https://docs.cloud.google.com/run/docs/configuring/services/secrets)

- Yahoo app references use `YAHOO_CLIENT_ID_REF` and `YAHOO_CLIENT_SECRET_REF`.
- The API also uses `AUTH_TOKEN_ENCRYPTION_KEY_REF`, `SUPABASE_URL_REF`, and `SUPABASE_KEY_REF`.

## GCP setup (one-time)

You do not create the Cloud Run service in the console. The first API workflow creates it.

1. Billing on the project. Enable `run`, `artifactregistry`, `iam`, `iamcredentials`, `sts`.
2. Artifact Registry Docker repo in the Cloud Run region.
3. Service account `github-deployer` with Artifact Registry Writer, Cloud Run Admin, and Service Account User on the default Compute Engine SA.
4. Workload Identity Federation pool `github`, OIDC provider `github`:
    - Issuer: `https://token.actions.githubusercontent.com`
    - Map `google.subject` → `assertion.sub`, `attribute.repository` → `assertion.repository`, `attribute.repository_owner` → `assertion.repository_owner`
    - Condition: `assertion.repository == "mlmar/draft-duck"`
5. Grant access on the pool: SA `github-deployer`, attribute `repository` = `mlmar/draft-duck`. Dismiss the credential-config download.
6. Set the GitHub variables above.

Walkthrough: [google-github-actions/auth](https://github.com/google-github-actions/auth#workload-identity-federation-through-a-service-account).

## How to verify

1. `npm run dev:api` binds `127.0.0.1:3300`. Finish the quiz, then use either Team's Yahoo connection or the signed-out draft board.
2. Run `npm test` and the workspace TypeScript checks.
3. `PUBLIC_BASE_PATH=/draft-duck/ PUBLIC_API_URL=https://example-run.app npm run build -w @draft-duck/client`. `app/client/dist/client/404.html` exists.
4. On the PR, **Verify deploy** is green.

## Cutover and rollback

1. Before a live Cloud Run callback, exclude managed request entries for the OAuth start and callback from the Cloud Logging sinks that would retain or export them. Include the service name and the request log ID in the exclusion, and verify it with a synthetic query marker before using a real Yahoo code. Application logging already removes OAuth query strings. [Cloud Run request logs](https://docs.cloud.google.com/run/docs/logging) · [Logging sink filters](https://docs.cloud.google.com/logging/docs/routing/overview)

    ```text
    resource.type="cloud_run_revision"
    resource.labels.service_name="draft-duck-api"
    log_id("run.googleapis.com/requests")
    httpRequest.requestUrl =~ "/auth/yahoo/(start|callback)([?]|$)"
    ```

2. Before merging, test the feature branch using the existing Yahoo app. For the local HTTPS setup above, confirm the app accepts the exact local test callback and keep its production callback in place. In one active league, verify consent, team ownership, complete rosters, same-period season totals, the current matchup, free-agent and waiver status, and sign-out. Omit any season or matchup view that cannot be verified. Complete the review and obtain explicit release approval.
3. Record the approved source SHA and the current Cloud Run revision and Pages build. Dispatch **Deploy API** for the approved source. This updates the active Cloud Run service. Record the deployed image digest and verify the updated API at the existing origin before merging to `main` for Pages publication.
4. Confirm Pages publishes the new client. Smoke-test a signed-out draft and the published Yahoo flow through sign-out. For broken sign-in or sign-out, private data exposure, or a broken public board, restore the previous Pages build and route Cloud Run traffic to the recorded prior revision, then recheck the public board. For an isolated stats issue, hide the affected view and keep the rest live. Retain the additive database migration and existing encryption key during rollback.

## Follow-up: prune images

Not in this deploy. After a few SHA tags exist, add **both** Artifact Registry cleanup policies (keep-only does nothing):

- Delete versions older than 30 days, any tag state.
- Keep the most recent 5 of `draft-duck-api`.

Console: Artifact Registry → repo → Cleanup policies. Or `gcloud artifacts repositories set-cleanup-policies`. Keep wins when both match. Live Cloud Run revisions already imported their digest. Deleting a registry copy only blocks redeploying that digest.

Manual:

```bash
gcloud artifacts docker images list REGION-docker.pkg.dev/PROJECT/REPO/draft-duck-api
gcloud artifacts docker images delete IMAGE@sha256:... --delete-tags
```

Do not add a GitHub Action that deletes images on every deploy.
