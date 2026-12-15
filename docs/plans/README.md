# Implementation plans and roadmaps

## Filename convention

Non-milestone plans use `YYYY-MM-DD-topic.md`, with a lowercase kebab-case topic. The date records creation and stays fixed across later revisions. For existing plans, use the first-add date in the repository history. Keep milestone plan names such as `M4-draft-assistant.md` and index names such as `README.md` unchanged.

## Active roadmaps

- [Team analysis refinement](2026-12-14-team-analysis-refinement.md) covers weekly category opportunities, current-roster benchmarks, and build strategy comparison. Automatic player diagnostics are a separate follow-up.

- [Yahoo roster analysis](2026-11-26-yahoo-roster-analysis.md) tracks the replacement of Team Lab with Yahoo league rosters, category results, and add/drop advice. The remaining implementation passed local integrated verification. Live Yahoo validation and release approval are pending.

- [Team lab](2026-10-06-team-lab.md): responsive roster and candidate workspace, average/total category chart, and reversible row/bulk swap previews are implemented on `main` as of `996e875`. Final user acceptance and deployment have not been verified in this review.

- [Player visualizations](2026-10-02-player-visualizations.md): authoritative contributions and the horizontal player drawer are implemented on `main`; compact charts for all six named builds are implemented on `feat/finish-player-visualizations`. Available automated and generated-output checks pass. On 2026-11-06 the user authorized mini-chart implementation before drawer acceptance; browser validation and Phase 2.2, Phase 2.3, and parent acceptance remain pending.

## Historical implementation plans

These plans record choices and proposed steps from earlier phases. Some work has since shipped or changed. Use the [roadmap](../README.md), current milestone status, and [experiment index](../experiments/ranking/README.md) to establish present behavior before following a plan.
