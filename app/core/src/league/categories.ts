import type { YahooCategory, YahooSeasonRank, YahooTeamStats, YahooValues } from './types.ts';
import { profileWeight } from '../profile/schema.ts';
import type { CatKey, DraftProfile } from '../types.ts';

type Percentile = { percentile: number; comparableTeams: number };
/** Honor explicit punts and disabled categories even when an older profile stores a positive intensity. */
export function yahooBuildWeight(profile: DraftProfile, key: CatKey): number {
    if (!profile.enabledCats.includes(key) || profile.stances[key] === 'punt') return 0;

    return profileWeight(profile, key);
}

export function valueFor(values: YahooValues, categoryId: string): number | null {
    const value = values[categoryId];
    return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

export function directionalDelta(category: YahooCategory, delta: number): number {
    return category.direction === 'lower' ? -delta : delta;
}

/** Leave an ambiguous team out of comparisons entirely, even if only one row has values. */
export function uniqueTeamRows<Team extends { teamKey: string }>(teams: Team[]) {
    const byKey = new Map<string, Team | null>();
    for (const team of teams) {
        byKey.set(team.teamKey, byKey.has(team.teamKey) ? null : team);
    }
    return [...byKey.values()].filter((team) => team !== null);
}

/** Rank comparable team values independently in each category. */
export function rankSeasonCategories(categories: YahooCategory[], teams: YahooTeamStats[]): YahooSeasonRank[] {
    return categories.flatMap((category) => {
        const comparable = teams
            .flatMap((team) => {
                const value = valueFor(team.values, category.id);
                return value === null ? [] : [{ teamKey: team.teamKey, value }];
            })
            .sort((left, right) => directionalDelta(category, right.value - left.value));

        // Competition ranking keeps the same rank on ties and skips the occupied positions afterward.
        let rank = 0;
        let previous: number | undefined;
        return comparable.map(({ teamKey, value }, index) => {
            if (value !== previous) rank = index + 1;

            previous = value;
            return { categoryId: category.id, teamKey, rank };
        });
    });
}

/** Convert competition ranks to percentiles using the midpoint of each tied group. */
export function categoryRankPercentiles(ranks: YahooSeasonRank[]) {
    const byCategory = new Map<string, Map<number, string[]>>();
    for (const { categoryId, teamKey, rank } of ranks) {
        const groups = byCategory.get(categoryId) ?? new Map<number, string[]>();
        const tiedTeams = groups.get(rank) ?? [];
        tiedTeams.push(teamKey);
        groups.set(rank, tiedTeams);
        byCategory.set(categoryId, groups);
    }

    const result = new Map<string, Map<string, Percentile>>();
    for (const [categoryId, groups] of byCategory) {
        const comparableTeams = [...groups.values()].reduce((total, teams) => total + teams.length, 0);
        const category = new Map<string, Percentile>();
        for (const [rank, teams] of groups) {
            const midpoint = rank - 1 + (teams.length - 1) / 2;
            const percentile = comparableTeams === 1 ? 50 : (1 - midpoint / (comparableTeams - 1)) * 100;
            for (const teamKey of teams) category.set(teamKey, { percentile, comparableTeams });
        }
        result.set(categoryId, category);
    }
    return result;
}
