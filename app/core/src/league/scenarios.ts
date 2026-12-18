import { yahooBuildWeight } from './categories.ts';
import type { DraftProfile } from '../types.ts';
import type { YahooCategory } from './types.ts';
import type { YahooLabPlayerSample, YahooRosterBuild, YahooTeamLabSnapshot } from './types.ts';
import { rankRosterBuild, rosterCategoryRate } from './roster.ts';

/** Replace only the manager's row, using the same peer values for every scenario. */
export function analyzeYahooRosterScenario(
    { actual, categories, roster, userTeamKey }: YahooTeamLabSnapshot,
    replacements: ReadonlyMap<string, YahooLabPlayerSample>
): YahooRosterBuild {
    if (!replacements.size) return actual;

    const mapped = categories.filter(({ key }) => key !== null);
    let partial = false;
    const players = roster.flatMap(({ playerKey, position, included, sample }) => {
        if (!included) {
            partial ||= position === null;
            return [];
        }

        const replacement = replacements.get(playerKey);
        if (replacement?.status === 'ready') return [replacement.production];
        if (replacement) {
            // An unmeasured pickup must not improve the scenario by disappearing from the calculation.
            partial = true;
            return [{ values: {}, shooting: {} }];
        }
        if (sample.status === 'ready') return [sample.production];

        partial ||= sample.status === 'missing';
        return [];
    });
    const values = Object.fromEntries(mapped.map((category) => [category.id, rosterCategoryRate(category, players)]));
    const teams = actual.teams.map((team) => (team.teamKey === userTeamKey ? { ...team, partial, values } : team));

    return rankRosterBuild(mapped, teams, userTeamKey);
}

/** Show measurable changes for every category and count their impact on the weighted build. */
export function measureRosterImpact(
    categories: YahooCategory[],
    profile: DraftProfile,
    userTeamKey: string,
    actual: YahooRosterBuild,
    scenario: YahooRosterBuild
) {
    const before = actual.teams.find(({ teamKey }) => teamKey === userTeamKey)?.values;
    const after = scenario.teams.find(({ teamKey }) => teamKey === userTeamKey)?.values;
    const changes = new Map<string, { delta: number; shooting: boolean; direction: 'improved' | 'declined' }>();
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
        const delta = Math.sign(difference) * magnitude;
        changes.set(id, { delta, shooting, direction: outcome });
        if (isWeighted) weighted[outcome]++;
    }

    return { changes, weighted };
}
