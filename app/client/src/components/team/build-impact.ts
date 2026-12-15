import { yahooBuildWeight, type DraftProfile, type YahooCategory, type YahooRosterBuild } from '@draft-duck/core';

const deltaFormat = new Intl.NumberFormat(undefined, { maximumFractionDigits: 1, signDisplay: 'exceptZero' });

export type CategoryImpact = {
    delta: string;
    direction: 'improved' | 'declined';
};

export type BuildImpact = ReturnType<typeof measureBuildImpact>;

/** Show measurable changes for every category and count their impact on the weighted build. */
export function measureBuildImpact(
    categories: YahooCategory[],
    profile: DraftProfile,
    userTeamKey: string,
    actual: YahooRosterBuild,
    scenario: YahooRosterBuild
) {
    const before = actual.teams.find(({ teamKey }) => teamKey === userTeamKey)?.values;
    const after = scenario.teams.find(({ teamKey }) => teamKey === userTeamKey)?.values;
    const changes = new Map<string, CategoryImpact>();
    const weighted = { improved: 0, declined: 0, unavailable: 0 };

    for (const { id, key, direction } of categories) {
        if (!key) continue;

        const isWeighted = yahooBuildWeight(profile, key) > 0;
        const previous = before?.[id];
        const next = after?.[id];
        if (previous == null || next == null) {
            if (isWeighted) weighted.unavailable++;
            continue;
        }

        const shooting = key === 'fgPct' || key === 'ftPct';
        const difference = (next - previous) * (shooting ? 100 : 1);
        // Classify at the same precision shown in the table.
        const magnitude = Math.round((Math.abs(difference) + Number.EPSILON) * 10) / 10;
        if (!magnitude) continue;

        const improved = direction === 'lower' ? difference < 0 : difference > 0;
        const outcome = improved ? 'improved' : 'declined';
        const delta = deltaFormat.format(Math.sign(difference) * magnitude);
        changes.set(id, { delta: shooting ? `${delta} pp` : delta, direction: outcome });
        if (isWeighted) weighted[outcome]++;
    }

    return { changes, weighted };
}
