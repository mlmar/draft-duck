# Draft Duck

Draft Duck helps fantasy basketball managers choose a build, prepare for a draft, and analyze a connected Yahoo league. The public draft board uses CSV season data and weighted category z-scores. The Team workspace uses Yahoo data for current rosters, season ranks, matchup scores, and roster scenarios in supported NBA head-to-head categories leagues.

See [Contributing](CONTRIBUTING.md) for the feature workflow, [architecture](docs/architecture/README.md) and [PR requirements](docs/engineering/pull-requests.md).

## Run locally

With Docker Compose, run these commands from the repo root. Stop any dev servers already using ports `3000` or `3300` first.

```sh
docker compose up --build
```

Open the client at `http://localhost:3000`. The API runs at `http://localhost:3300`. Both services log to this terminal and stop with `Ctrl+C`. Client and API source edits reload automatically. Run `docker compose up --build` again after changing workspace manifests, the lockfile, or build-time configuration so Compose recreates the services with the updated images. Restart the API after changing CSV data.

The default stack runs without `.env`. For live Yahoo sign-in, follow the [optional local HTTPS setup](docs/deploy.md#local-yahoo-https-with-docker).

For native development, use Node.js 22.22.1 or newer in the 22.x line to match CI and lint-staged. Run `npm ci`, copy `.env.example` to `.env` if needed, then run `npm run dev:api` and `npm run dev:client` in separate terminals. Run `npm run check` and `npm test` before submitting changes. See [architecture and change standards](docs/00-product-and-stack.md).

## Current ranking and research

The live `/rank` endpoint scores the selected 2025–26 per-game, per-36, or totals view. The other views supply sleeper/dud comparisons. It does **not** use the experimental blend. The [ranking spec](docs/M2-ranking-engine.md) explains the production formula.

Five consecutive season sets, including advanced-stat CSVs, support reproducible [ranking experiments](docs/experiments/ranking/README.md). The original held-out comparison and two historical replication checks did not establish a better blended rule, so production ranking remains unchanged.

## Project map

- `app/client`: TanStack Start quiz, draft board, and Yahoo Team workspace
- `app/api`: Fastify draft ranking, Yahoo OAuth, and authenticated league reads
- `app/core`: Profile schema, CSV draft ranking, and Yahoo category analysis
- `app/data`: season CSV exports
- `docs`: [roadmap](docs/README.md), milestone history, experiment records, and [deployment guide](docs/deploy.md)

The saved build lives in `dd.draftProfile` in the browser. The Team workspace requires Yahoo authorization, while the draft board is public. [Yahoo workspace behavior and verification](docs/changes/2026-12-02-yahoo-roster-analysis.md)
