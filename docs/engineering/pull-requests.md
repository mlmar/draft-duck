# Pull requests

Use the [template](../../.github/pull_request_template.md) for every PR. Choose a short imperative title and one outcome per branch. Use feat/, fix/, refactor/, maintenance/ or docs/ with a kebab-case topic. Complete every applicable section. Replace generic QA lines with reproducible actions and expected outcomes. Explain inapplicable checks. Include sanitized before and after evidence for visual changes.

## Independent review

Read the base-to-head diff before relying on the checklist. Describe observed behavior in one sentence, then compare with intent. Check ownership, dependency direction, duplication, unnecessary abstractions, state restoration, contracts, failure paths, tested revision and current docs. Cite the location, consequence, correction and confirming check for each blocking finding. New architecture violations block acceptance. Record unrelated existing issues separately. Recheck corrections and distinguish local evidence from published CI.

## Example 1. Restore a saved board view

- **Intent and behavior.** Draft users lost their view after reload. Restore it for the current tab.
- **Implementation and architecture.** Draft preferences read the existing session key on mount. Local state handles blocked storage. No new dependency.
- **Compatibility.** Missing keys use the full board. Ranking inputs stay unchanged.
- **Verification and QA.** In this example, check and tests passed. Select Your picks, reload and confirm selection. Block storage, reload and confirm the full board. Verify original ranks.
- **Review and risks.** Checked the feature boundary, fallback tests and Draft guide. No migration. Cross-tab persistence is outside scope.

## Example 2. Compare roster strengths

- **Intent and behavior.** Managers can compare their roster to peers. Missing evidence shows unavailable.
- **Implementation and architecture.** Core computes percentiles, the authorized API service supplies normalized samples and Team renders the accepted snapshot. Reusing the snapshot avoids another provider read.
- **Compatibility.** Existing league responses remain valid. No credentials in query keys.
- **Verification and QA.** In this example, check, tests and Pages build passed. Stub checks covered partial samples, an expired session and switching leagues during refresh. Previous league data disappeared.
- **Review and risks.** Reviewed producer and consumer fixtures, dependencies, Team guide and complete diff. Live Yahoo remains unverified.

These are illustrative summaries. In a submitted PR record actual commands, evidence and checklist results.
