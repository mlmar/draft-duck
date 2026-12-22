import type { YahooCategory, YahooMatchup, YahooMatchupResult, YahooTeamStats } from './types.ts';
import { valueFor, directionalDelta, uniqueTeamRows } from './categories.ts';

const RANGE_SHARE_EPSILON = 1e-10;
/** Compare the selected manager's credited matchup line with their one scheduled opponent. */
export function compareMatchupCategories(
    categories: YahooCategory[],
    teams: YahooTeamStats[],
    userTeamKey: string,
    officialWinners?: ReadonlyMap<string, string | null>
): YahooMatchupResult[] {
    const ownTeam = teams.find((team) => team.teamKey === userTeamKey);
    const opponent = teams.find((team) => team.teamKey !== userTeamKey);

    return categories.map((category) => {
        const categoryId = category.id;
        if (teams.length !== 2 || !ownTeam || !opponent) return { categoryId, outcome: 'unavailable' };

        // Yahoo can settle rounded ties or apply minimum attempts independently of the totals.
        const winner = officialWinners?.get(categoryId);
        if (winner === null) return { categoryId, outcome: 'tied' };
        if (winner === userTeamKey) return { categoryId, outcome: 'ahead' };
        if (winner === opponent.teamKey) return { categoryId, outcome: 'behind' };

        const ownValue = valueFor(ownTeam.values, categoryId);
        const opponentValue = valueFor(opponent.values, categoryId);
        if (ownValue === null || opponentValue === null) return { categoryId, outcome: 'unavailable' };

        const lead = directionalDelta(category, ownValue - opponentValue);
        if (lead === 0) return { categoryId, outcome: 'tied' };

        return { categoryId, outcome: lead > 0 ? 'ahead' : 'behind' };
    });
}

type MatchupGapBand = 'close-deficit' | 'large-deficit' | 'narrow-lead' | 'wide-lead';

function matchupGapBand(outcome: YahooMatchupResult['outcome'], rangeShare: number | null): MatchupGapBand | null {
    if (rangeShare === null || (outcome !== 'ahead' && outcome !== 'behind')) return null;

    // Fractional shooting rates can land a few ulps either side of a cutoff.
    if (rangeShare <= 0.25 + RANGE_SHARE_EPSILON) return outcome === 'behind' ? 'close-deficit' : 'narrow-lead';
    if (rangeShare >= 0.5 - RANGE_SHARE_EPSILON) return outcome === 'behind' ? 'large-deficit' : 'wide-lead';
    return null;
}

/** Compare credited gaps with the same week's spread, independently of build priorities. */
export function compareYahooMatchupGaps(matchup: YahooMatchup, userTeamKey: string) {
    const own = matchup.teams.find(({ teamKey }) => teamKey === userTeamKey);
    const opponent = matchup.teams.find(({ teamKey }) => teamKey !== userTeamKey);
    const outcomes = new Map(matchup.results.map(({ categoryId, outcome }) => [categoryId, outcome]));
    const weekly = matchup.weeklyRanks;
    const weeklyTeams =
        matchup.week !== null &&
        Number.isInteger(matchup.week) &&
        matchup.week > 0 &&
        weekly?.coverage !== 'unavailable'
            ? uniqueTeamRows(weekly?.teams ?? [])
            : [];

    return matchup.categories.map((category) => {
        const outcome = outcomes.get(category.id) ?? 'unavailable';
        const ownValue = valueFor(own?.values ?? {}, category.id);
        const rivalValue = valueFor(opponent?.values ?? {}, category.id);
        const rawMargin =
            matchup.coverage === 'unavailable' || outcome === 'unavailable' || ownValue === null || rivalValue === null
                ? null
                : directionalDelta(category, ownValue - rivalValue);

        const margin = Number.isFinite(rawMargin) ? rawMargin : null;
        const values = new Map<string, number>();
        for (const { teamKey, values: weeklyValues } of weeklyTeams) {
            const value = valueFor(weeklyValues, category.id);
            if (value !== null) values.set(teamKey, value);
        }

        let rangeShare: number | null = null;
        // Keep the numeric gap visible, but only describe a lead the totals support.
        const consistent =
            (outcome === 'ahead' && margin !== null && margin > 0) ||
            (outcome === 'behind' && margin !== null && margin < 0) ||
            (outcome === 'tied' && margin === 0);

        if (
            consistent &&
            category.key &&
            margin !== null &&
            values.size >= 4 &&
            own &&
            opponent &&
            values.get(own.teamKey) === ownValue &&
            values.get(opponent.teamKey) === rivalValue
        ) {
            const spread = Math.max(...values.values()) - Math.min(...values.values());
            if (spread > 0 && Number.isFinite(spread)) rangeShare = Math.abs(margin) / spread;
        }

        return {
            category,
            outcome,
            margin,
            measuredTeams: values.size,
            rangeShare,
            band: matchupGapBand(outcome, rangeShare)
        };
    });
}
