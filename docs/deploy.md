# Deploy Draft Duck

GitHub Pages serves the client, and Cloud Run serves Fastify. Team uses the API for Yahoo consent and authorized league reads. The deprecated CSV board still works without a Yahoo connection.

```text
https://mlmar.github.io/draft-duck/  →  Cloud Run /rank, /auth/yahoo/*, and /yahoo/leagues*
```

Use the [quickstart](../README.md#run-locally) for local development or [fixture-based verification](engineering/testing.md) for Team without live Yahoo credentials. For production, review [GitHub Actions](#github-actions), [verification](#how-to-verify) and [rollback](#cutover-and-rollback) before a release.

## Local vs production

| Variable            | Local                   | Production                              |
| ------------------- | ----------------------- | --------------------------------------- |
| `PUBLIC_BASE_PATH`  | `/`                     | `/draft-duck/` (Pages project path)     |
| `PUBLIC_API_URL`    | `http://localhost:3300` | Cloud Run origin, no trailing slash     |
| `CLIENT_ORIGIN`     | `http://localhost:3000` | `https://mlmar.github.io`               |
| `API_PORT` / `PORT` | `API_PORT=3300`         | Cloud Run injects `PORT` (usually 8080) |
| `HOST`              | `127.0.0.1` (default)   | image sets `HOST=0.0.0.0`               |
| `CSV_PATH`          | per-game file only      | same path inside the image              |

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

Run `docker compose up --build`. Open `http://localhost:3000/team` and select **Connect Yahoo**. To return to the HTTP-only stack, stop Compose with `Ctrl+C`, remove `COMPOSE_PROFILES=yahoo`, set `PUBLIC_API_URL=http://localhost:3300`, and run `docker compose up` again.

## Runtime requirements

These locks are why the first public deploy works. Do not loosen them to "make CI nicer."

| Lock                                                                                                                                               | Why                                                                                                                                                           |
| -------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Local API binds `127.0.0.1` unless `HOST` is set. The Dockerfile sets `HOST=0.0.0.0`.                                                              | Cloud Run needs all interfaces. `npm run dev:api` must not sit on the LAN.                                                                                    |
| `404.html` is copied only from `dist/client/_shell.html` into that same folder.                                                                    | The production `client` job publishes `app/client/dist/client`. A hit in `dist/` or `.output/` would exit 0 and Pages would still 404 `/draft`.               |
| Production `PUBLIC_API_URL` is `https://`, no trailing slash, not loopback, origin only.                                                           | The client concatenates `${API_URL}/rank`. Localhost or a slash ships a dead board. Checked by `assert-public-api-url.mjs`.                                   |
| Vite `base` has a trailing slash. Router `basepath` does not (`undefined` for `/`).                                                                | `base-path.test.ts`. A missing leading slash is prefixed so the base is never relative.                                                                       |
| The production workflow triggers on `push` to `main` plus `workflow_dispatch`. Not `pull_request` closed.                                          | Closed-PR runs get a read-only GHA cache. `cache-to: type=gha` can fail the job before Cloud Run updates.                                                     |
| PRs run [verify-deploy.yml](../.github/workflows/verify-deploy.yml) (`npm run check`, tests, Pages build and fallback, API image build and smoke). | PR verification does not deploy. A broken image or missing shell must fail the PR.                                                                            |
| Cloud Run `--max-instances=3`, `--memory=512Mi`, `--timeout=60`.                                                                                   | `--allow-unauthenticated` stays. CORS is not access control. Max instances is the cost cap. Bump memory to `1Gi` only if boot OOM or the startup probe fails. |
| Image `npm ci` uses `--ignore-scripts`, drops Vite, PostCSS, and source-map-js, then `node node_modules/esbuild/install.js`. `HUSKY=0`.            | The workspace install can include client tooling. Initialize the API's esbuild directly after skipping install scripts.                                       |

`npm test` runs core, client, and Fastify injection tests.

## GitHub Actions

```text
PR to main                              → Verify deploy
push to main                            → Deploy production: API → Pages
manual dispatch with api_only enabled   → Deploy production: API
manual dispatch with api_only disabled  → Deploy production: API → Pages
```

A PR runs **Verify deploy**. Every push to `main`, including documentation-only changes, runs **Deploy production**.

| Workflow                                                 | What it does                                                                                                                                               |
| -------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [Verify deploy](../.github/workflows/verify-deploy.yml)  | Run contributor checks and tests, build the Pages client and API image, and smoke-test the API image locally on the runner.                                |
| [Deploy production](../.github/workflows/deploy-api.yml) | Deploy the image digest to Cloud Run and verify the live API. For a full release, build and publish Pages from the same commit after the API job succeeds. |

The Pages job checks API health, expects a session challenge from the Yahoo league endpoint, and verifies CORS for protected reads and sign-out from Pages. For initial Pages setup, select `build/client` and `/` in the repository's Pages settings. Production runs share a concurrency group and finish any release already in progress before starting another.

### Repository variables

Edit these settings under **Settings → Secrets and variables → Actions → Variables → Repository variables**. Use this location even when the repo already has a `github-pages` environment. [Repository variables](https://github.com/mlmar/draft-duck/settings/variables/actions)

| Repository variable   | Where to find the value in Google Cloud                                                                                                                                                                                   |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GCP_PROJECT_ID`      | **Project selector → ID** for the deploy project.                                                                                                                                                                         |
| `GCP_REGION`          | **Cloud Run → Services → Region**. Use the same region for the Artifact Registry repository.                                                                                                                              |
| `GCP_AR_REPOSITORY`   | **Artifact Registry → Repositories**. Use the Docker repository name.                                                                                                                                                     |
| `CLOUD_RUN_SERVICE`   | **Cloud Run → Services**. Use the service name.                                                                                                                                                                           |
| `WIF_PROVIDER`        | **IAM & Admin → Workload Identity Federation → pool → provider**. Use the full provider resource name, in the form `projects/PROJECT_NUMBER/locations/global/workloadIdentityPools/POOL_ID/providers/PROVIDER_ID`.        |
| `WIF_SERVICE_ACCOUNT` | **IAM & Admin → Service Accounts**. Use the email of the deployer account authorized by the provider and pool.                                                                                                            |
| `PUBLIC_API_URL`      | **Cloud Run → service details → URL**. Use the HTTPS origin without a trailing slash, path, or query. The production API job appends `/auth/yahoo/callback` for Yahoo’s redirect. The Pages job uses the same API origin. |

The deployer account pushes the image and updates Cloud Run. The service account attached to the Cloud Run revision reads the credentials at runtime. [Workload Identity Federation](https://docs.cloud.google.com/iam/docs/workload-identity-federation-with-deployment-pipelines#github-actions) · [Cloud Run service identity](https://docs.cloud.google.com/run/docs/securing/service-identity)

### Secret Manager references

Store the five backend values in Secret Manager in the deploy project. GitHub receives only the `NAME:VERSION` references. Repository variables can appear unmasked in public Actions logs, so keep credential values in Secret Manager and use placeholders when sharing examples. [GitHub variable visibility](https://docs.github.com/en/actions/concepts/workflows-and-actions/variables) · [Cloud Run secret configuration](https://docs.cloud.google.com/run/docs/configuring/services/secrets)

| GitHub repository variable      | Cloud Run environment variable receiving the stored value |
| ------------------------------- | --------------------------------------------------------- |
| `YAHOO_CLIENT_ID_REF`           | `YAHOO_CLIENT_ID`                                         |
| `YAHOO_CLIENT_SECRET_REF`       | `YAHOO_CLIENT_SECRET`                                     |
| `AUTH_TOKEN_ENCRYPTION_KEY_REF` | `AUTH_TOKEN_ENCRYPTION_KEY`                               |
| `SUPABASE_URL_REF`              | `SUPABASE_URL`                                            |
| `SUPABASE_KEY_REF`              | `SUPABASE_KEY`                                            |

1. In [Secret Manager](https://console.cloud.google.com/security/secret-manager), select the project from `GCP_PROJECT_ID`. Open the existing secret and find its **Enabled** version under **Versions**. Use **Add new version** when the credential changes or the secret has no version. Create a secret when there is no existing entry for that credential. For the encryption key, preserve the key already used by existing Yahoo auth records. [Add a secret version](https://docs.cloud.google.com/secret-manager/docs/add-secret-version)
2. In **Cloud Run → service details → Revision History**, select the revision serving traffic and open **Security**. Read **Service account**, or find `serviceAccountName` in that revision’s **YAML** tab. Grant that account **Secret Manager Secret Accessor** (`roles/secretmanager.secretAccessor`) on each referenced secret under its **Permissions**. [View revision details](https://docs.cloud.google.com/run/docs/managing/revisions#view-revision-details) · [Grant access to a secret](https://docs.cloud.google.com/secret-manager/docs/manage-access-to-secrets#grant-access)
3. In GitHub **Repository variables**, set each `*_REF` to the exact case-sensitive Secret Manager name plus its enabled numeric version. For example, `SUPABASE_URL_REF=EXAMPLE_SUPABASE_URL:3` means the Secret Manager entry is `EXAMPLE_SUPABASE_URL` and version `3` supplies `SUPABASE_URL` to Cloud Run. Use the numeric version shown in Secret Manager.
4. When ready to roll out, open **Actions → Deploy production → Run workflow** on `main`. Leave `api_only` enabled for an API-only rollout, or disable it to publish Pages after the API passes verification. Follow the [cutover and rollback checks](#cutover-and-rollback) for live Yahoo validation.

### Troubleshoot deployment failures

| What you see in Actions                                    | Where to check and what to update                                                                                                                                                                                                                                                                                                                       |
| ---------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `Set every OAuth Secret Manager reference to NAME:VERSION` | Open **Repository variables**. An empty `*_REF` in the step environment means the workflow did not receive the value. Check the exact GitHub key and use a short secret name with a positive numeric version, such as `EXAMPLE_SUPABASE_URL:3`.                                                                                                         |
| Deploy points to the wrong secret name                     | Read the target in the failed deploy line and compare it with the exact Secret Manager name, including case and underscores. The GitHub variable key `SUPABASE_URL_REF` and a value such as `EXAMPLE_SUPABASE_URL:3` serve different purposes. Correct the value in GitHub and start a fresh **Deploy production** run.                                 |
| Secret or version `NOT_FOUND`                              | Select the project from `GCP_PROJECT_ID` in Secret Manager. Find the exact secret and open **Versions**. Add a version if the secret is empty, or point the GitHub variable to an existing enabled version.                                                                                                                                             |
| Cloud Run reports `Permission denied on secret`            | Verify the secret and version named in the error exist and the version is enabled. Then check that the revision service account named in the error has **Secret Manager Secret Accessor** on that secret.                                                                                                                                               |
| Pages expects `401` but `/yahoo/leagues` returns `404`     | Confirm `PUBLIC_API_URL` is the intended Cloud Run origin and check the API workflow first. After correcting the API configuration, dispatch a fresh **Deploy production** run from the intended release source with `api_only` disabled. The preflight checks `/health`, the unauthenticated `401` on `/yahoo/leagues`, and CORS for the Pages origin. |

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
3. Record the approved source SHA and the current Cloud Run revision and Pages build. Dispatch **Deploy production** for the approved source with `api_only` enabled. This updates the active Cloud Run service. Record the deployed image digest and verify the updated API at the existing origin before merging to `main` for Pages publication.
4. Confirm the full **Deploy production** run verifies the API and publishes Pages from the same SHA. Smoke-test a signed-out draft and the published Yahoo flow through sign-out. For broken sign-in or sign-out, private data exposure, or a broken public board, restore the previous Pages build and route Cloud Run traffic to the recorded prior revision, then recheck the public board. For an isolated stats issue, hide the affected view and keep the rest live. Retain the additive database migration and existing encryption key during rollback.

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
