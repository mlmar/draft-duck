# Contributing to Draft Duck

Start with [local setup](README.md#run-locally) and [repository instructions](AGENTS.md). The same workflow applies to developers and agents. No chat history or personal tooling is needed to understand the design.

1. Inspect `git status -sb` and the diff against the intended base. Preserve work outside the task. Identify one outcome and the users affected.
2. Read the [architecture map](docs/architecture/README.md) and [current feature guide](docs/README.md). Trace an existing caller through its state owner and failure path. Check adjacent consumers before changing shared behavior.
3. Use the [feature guide](docs/engineering/feature-development.md) to place code, define compatibility and choose observable acceptance cases. For substantial cross-workspace work, record the map under [plans](docs/plans/README.md).
4. Branch from the intended base, for example `git switch -c feat/roster-comparison`. Follow the existing formatter and readability rules. Keep unrelated cleanup separate.
5. Update the owning guides in the same change. Record new architectural constraints in a [decision](docs/architecture/decisions/README.md). Preserve dated history.
6. Run [verification](docs/engineering/testing.md). Review the complete diff, including new files, against the [review criteria](docs/engineering/pull-requests.md).
7. When authorized, commit the reviewed files, push the branch and open a PR targeting main. Use the [template](.github/pull_request_template.md) in GitHub or supply the completed body to `gh pr create --base main --title "..." --body-file ...`. Confirm the published diff and checks match the reviewed revision.

## Keeping documentation current

- Update the [feature guide](docs/README.md#current-product) for behavior, the [architecture map](docs/architecture/README.md) for ownership and the [system overview](docs/00-product-and-stack.md) for cross-workspace flows and contracts.
- When a manager sees a new label, calculation or workflow, check [How it works](app/client/src/routes/how-it-works.tsx) and the README. Keep examples consistent with the rendered interface and tested calculations.
- Explain local constraints in source comments. Update stale rationale with the code that invalidates it. Keep dated evidence and frozen research intact.
- Link new guides from their index. Mark proposed, deprecated or historical material explicitly. Check headings and links manually outside the current document set covered by `npm run check:docs`.

### Editor references

The [comment conventions](.cursor/rules/code-comments.mdc) and [design direction](.impeccable/direction.md) supply editor context. For a dated change note, the repository includes instructions for [Codex](.agents/skills/summarize-latest-changes/SKILL.md) and [Cursor](.cursor/skills/summarize-latest-changes/SKILL.md). Add the note to the [change index](docs/changes/README.md).

## Definition of done

The requested outcome works, including recovery and neighboring consumers. Each responsibility has an owner, dependencies follow the architecture, and compatibility decisions are explicit. Tests, current documentation and the PR describe the same behavior. Resolve blocking review findings and disclose pending verification.
