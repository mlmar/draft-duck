# Set up the durable Yahoo roster analysis plan records

**Revision:** Setup v1, based on the approved 2026-11-26 project plan. **Repository:** `feature/roster-analysis` at `b67f4f7`. **Status:** Accepted on 2026-11-26. The [project index](2026-11-26-yahoo-roster-analysis.md) owns shared criteria and sequencing.

## 1. Objective and scope

Recheck the repository baseline and create the linked records before OAuth implementation, dependency changes, database work, or deployment. The approved attachment authorizes creating these files when execution begins.

## 2. Acceptance criteria

| #    | Observable outcome                                                                                                                 | Check method                                                                             | Owner               | Status |
| ---- | ---------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- | ------------------- | ------ |
| S0.1 | The branch, clean starting checkout, quiz completion, Team route, Fastify registration, and deploy workflow behavior are verified. | Inspect Git and the current source and run the baseline suites.                          | Main                | Passed |
| S0.2 | The dated project index and five distinct slice records are present, linked, and cover the approved plan.                          | Compare the records with the attachment and validate local links and heading references. | Main                | Passed |
| S0.3 | The changes are limited to the seven intended Markdown files and contain no secret values or private league data.                  | Inspect changed paths and run whitespace and formatting checks on the entire diff.       | Main                | Passed |
| S0.4 | A fresh-context reviewer checks the setup result, and the user accepts it before slice 1 begins.                                   | Record review findings, any corrections, and user acceptance.                            | Reviewer, then user | Passed |

## 3. Verified findings

- Git reported `feature/roster-analysis`, HEAD `b67f4f7`, and no tracked or untracked changes before writing.
- The [quiz](https://github.com/mlmar/draft-duck/blob/796a251192588eebb8599167a862d72c65508782/app/client/src/components/onboard/onboard-quiz.tsx) calls `draftProfileSchema.safeParse` and `setProfile` before navigation to `/draft`. The [Team route](../../app/client/src/routes/team.tsx) sets `ssr: false` and mounts `TeamWorkspace` in `PageShell`.
- The [Fastify entry point](../../app/api/src/index.ts) registers CORS, `GET /health`, `GET /players`, and `POST /rank` before listening. `/rank` validates its request with `rankRequestSchema.safeParse`.
- [Deploy API](../../.github/workflows/deploy-api.yml) and [Deploy client](https://github.com/mlmar/draft-duck/blob/2f4ed61aca4c74c95148101b68cdd0755d1c9169/.github/workflows/deploy-client.yml) independently run on pushes to `main` or manual dispatch. [Verify deploy](../../.github/workflows/verify-deploy.yml) checks tests, the Pages build and fallback, and a Docker build on pull requests.
- On 2026-11-26 in the local workspace at `b67f4f7`, `npm test` passed 114 core and 42 client tests. This establishes the existing suite baseline.

## 4. Units

| Unit          | Destination                                                                                                                                                                                                                                                                                             | Build map                                                                                                                       | Required differences                                                                                         | Acceptance checks | Owner |
| ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ | ----------------- | ----- |
| Shared plan   | [Project index](2026-11-26-yahoo-roster-analysis.md) and [Plans](README.md)                                                                                                                                                                                                                             | Use the dates and Active roadmaps section from the existing plans index.                                                        | Add a project-level entry and canonical shared A1–A6 criteria and handoff.                                   | S0.2–S0.3         | Main  |
| Slice records | This setup record, [OAuth](2026-11-26-yahoo-roster-analysis-01-oauth-session.md), [league data](2026-11-26-yahoo-roster-analysis-02-league-data.md), [analysis and workspace](2026-11-26-yahoo-roster-analysis-03-analysis-workspace.md), and [release](2026-11-26-yahoo-roster-analysis-04-release.md) | Follow the existing dated Markdown convention and the workflow checkpoint template. The project index owns shared requirements. | Give each slice its own build map, decisions, dependencies, artifacts, approvals, evidence, and open issues. | S0.2–S0.4         | Main  |

## 5. Reuse and invention log

The existing [plans index](README.md) provides filenames and discovery. The [Team Lab roadmap](2026-10-06-team-lab.md) shows how the repository records evidence and handoffs. The approved project plan calls for five separate slice records, which use the workflow template and link back to shared scope.

## 6. Order and dependencies

### 0. Review documentation setup

Verify the baseline, write the index and records, check links and coverage, and obtain fresh review. The current result packet covers S0.1–S0.4. User acceptance opens the next planning step.

## 8. Decisions to confirm

| Decision                   | Recommended default                                                                                | Needed before        | Status                                       |
| -------------------------- | -------------------------------------------------------------------------------------------------- | -------------------- | -------------------------------------------- |
| Record placement and names | Store each record under `docs/plans/` with the 2026-11-26 creation date and the approved suffixes. | Setup                | Approved in the attachment                   |
| Setup and OAuth approval   | Accept the setup result first, then review the detailed OAuth plan.                                | OAuth implementation | Setup accepted. OAuth plan approval pending. |

## 9. Risks and escalation

Keep local credentials and private league data out of the records. Queued records capture approved direction and planned evidence. Expand each into a grounded implementation plan before its own approval. Log material deviations in the applicable records.

## 10. Checks plan

- Main rechecks Git, source, and the baseline suites as recorded above.
- Main checks relative links and anchors in the new records and verifies that the changed paths consist of the six new documents and the plans index. Run Prettier and diff whitespace checks on those files.
- The fresh-context reviewer compares the exact documentation diff with the approved attachment and setup criteria using the workflow rubric. Record any corrections and their checks before asking for acceptance.

## 12. Outputs

The [project index](2026-11-26-yahoo-roster-analysis.md), five slice records linked above, and the update to the [plans index](README.md).

## Review evidence

- Main verified S0.1–S0.3 on 2026-11-26 at `b67f4f7` in the local worktree. Baseline results are recorded above. The link check resolved 74 relative links, and the criterion check confirmed A1–A6. Git confirmed the seven intended Markdown paths. Prettier, `git diff --check` for the plans index, and `git diff --no-index --check` for new files passed.
- The fresh-context read-only reviewer checked the approved attachment against `git diff -- docs/plans/README.md` and `git diff --no-index -- /dev/null <file>` for each new record on 2026-11-26. The review confirmed scope, placement, coverage, local links, and checkpoint sequencing, and reported zero blocking findings. The named workflow helper was unavailable, so the reviewer applied the workflow rubric directly in a fresh context. The baseline test counts come from the main thread's run.
- The user accepted the open setup checkpoint on 2026-11-26 with “slices look good.” Feature, migration, browser, and live checks belong to their respective slices.

**Next action:** Present the detailed [OAuth and session plan](2026-11-26-yahoo-roster-analysis-01-oauth-session.md) for approval.
