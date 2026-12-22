# Draft Duck

[Open Draft Duck](https://mlmar.github.io/draft-duck/) · [How it works](https://mlmar.github.io/draft-duck/how-it-works) · [Documentation](docs/README.md)

Draft Duck helps fantasy basketball managers see where their Yahoo roster is strong, decide which categories to prioritize and test a swap before making a move. Team supports Yahoo NBA head-to-head categories leagues.

## What you can do

- **Choose a build.** Start with a preset, answer a few questions or pick your own category priorities. A build records which categories matter most to you.
- **Connect Yahoo.** See how your current players compare with other rosters in your league. Check how well your team fits your build and compare alternatives.
- **Read the matchup.** Choose a week in Matchup to compare category margins and see earlier meetings with that opponent. Choose a completed week in Season to see cumulative league rankings through that week.
- **Test a swap.** Replace a player in a scenario and compare category rates and ranks. Close the scenario to return to your actual roster.

## How it works

Your build stays in this browser. Giving blocks more weight makes them count more toward your roster fit. Punting a category gives it no weight in that score. Yahoo still scores every league category.

Team uses read-only Yahoo access. It compares the season rates of players on today's rosters, so a recent trade can change your roster comparison without changing past results. Make real transactions in Yahoo.

## Run locally

From the repository root, free ports 3000 and 3300 and start Docker Compose.

```sh
docker compose up --build
```

Open [the client](http://localhost:3000) and check [API health](http://localhost:3300/health). The default stack needs no `.env` for build selection. Both services reload source edits and stop with Ctrl+C. Rebuild after manifest, lockfile or build configuration changes. Restart the API after replacing CSV data.

For native development, use Node 22.22.1 or later in the 22.x line. Run `npm ci`, copy `.env.example` to `.env` if needed, then run `npm run dev:api` and `npm run dev:client` in separate terminals.

To exercise Team, use the [local Yahoo fixtures](docs/engineering/testing.md) or configure [live Yahoo sign-in over HTTPS](docs/deploy.md#local-yahoo-https-with-docker).

## Project structure

| Workspace            | Responsibility                                                                  |
| -------------------- | ------------------------------------------------------------------------------- |
| [Client](app/client) | TanStack Start and React pages, build editing, browser storage and Team views   |
| [API](app/api)       | Fastify, Yahoo sign-in, authorized league reads and provider data normalization |
| [Core](app/core)     | Shared profile validation, category comparisons and roster analysis             |
| [Data](app/data)     | Season CSV exports for legacy rankings and offline research                     |

## Development and verification

After `npm ci`, run `npm run check` and `npm test` from the root. Follow the [contribution workflow](CONTRIBUTING.md) for feature-specific checks and PR review.

## Documentation

Start with the [documentation index](docs/README.md) for feature guides, historical records and deprecated features. See [architecture](docs/architecture/README.md) for code ownership and [deployment](docs/deploy.md) for GitHub Pages and Cloud Run.
