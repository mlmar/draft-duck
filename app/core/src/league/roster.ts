import type { YahooCategory, YahooProduction, YahooRosterBuild, YahooValues } from './types.ts';
import { mean } from '../stats/stats.ts';
import {
    valueFor,
    directionalDelta,
    uniqueTeamRows,
    rankSeasonCategories,
    categoryRankPercentiles
} from './categories.ts';
import { rosterShooting } from './shooting.ts';

type RosterProduction = { teamKey: string; name: string; players: YahooProduction[]; partial: boolean };
/** Compare current roster composition using Yahoo per-game samples for every team. */
export function analyzeYahooRosterBuild(
    categories: YahooCategory[],
    rosters: RosterProduction[],
    userTeamKey: string
): YahooRosterBuild {
    const mapped = categories.filter(({ key }) => key !== null);
    const teams = rosters.map(({ teamKey, name, players, partial }) => ({
        teamKey,
        name,
        partial,
        values: Object.fromEntries(mapped.map((category) => [category.id, rosterCategoryRate(category, players)]))
    }));

    return rankRosterBuild(mapped, teams, userTeamKey);
}

export type YahooRosterOpportunity = {
    category: YahooCategory;
    ownRate: number | null;
    peerMedian: number | null;
    peerCount: number;
    totalPeers: number;
    margin: number | null;
    shortfall: number | null;
    relativeShortfall: number | null;
};

/** Ignore rounding noise from averages and medians without rounding real gaps to display precision. */
export function rosterRateDelta(category: YahooCategory, rate: number, baseline: number): number {
    const delta = rate - baseline;
    const tolerance = 1e-12 * Math.max(1, Math.abs(rate), Math.abs(baseline));

    if (Math.abs(delta) <= tolerance) return 0;

    return directionalDelta(category, delta);
}

/** Measure today's roster against other rosters on the same Yahoo season basis. */
export function compareYahooRosterOpportunities(
    build: YahooRosterBuild,
    categories: YahooCategory[],
    userTeamKey: string
): YahooRosterOpportunity[] {
    const teams = uniqueTeamRows(build.teams);
    const ownTeam = teams.find(({ teamKey }) => teamKey === userTeamKey);
    const peers = teams.filter(({ teamKey, partial }) => teamKey !== userTeamKey && !partial);
    const totalPeers = new Set(build.teams.map(({ teamKey }) => teamKey).filter((key) => key !== userTeamKey)).size;

    const rows = categories.flatMap((category) => {
        if (!category.key) return [];

        const ownRate = valueFor(ownTeam?.values ?? {}, category.id);
        const rates = peers
            .flatMap(({ values }) => {
                const rate = valueFor(values, category.id);
                return rate === null ? [] : [rate];
            })
            .sort((left, right) => left - right);
        const row: YahooRosterOpportunity = {
            category,
            ownRate,
            peerCount: rates.length,
            totalPeers,
            peerMedian: null,
            margin: null,
            shortfall: null,
            relativeShortfall: null
        };

        if (!ownTeam || ownTeam.partial || ownRate === null || rates.length < 3) return [row];

        const middle = Math.floor(rates.length / 2);
        const peerMedian = rates.length % 2 ? rates[middle]! : rates[middle - 1]! / 2 + rates[middle]! / 2;
        const margin = rosterRateDelta(category, ownRate, peerMedian);
        if (!Number.isFinite(margin)) return [row];

        const shortfall = Math.max(0, -margin);
        const spread = rates[rates.length - 1]! - rates[0]!;
        const relativeShortfall = Number.isFinite(spread) && spread > 0 ? shortfall / spread : null;
        return [
            {
                ...row,
                peerMedian,
                margin,
                shortfall,
                relativeShortfall: Number.isFinite(relativeShortfall) ? relativeShortfall : null
            }
        ];
    });

    return rows.sort((left, right) => {
        if (left.relativeShortfall === null) return right.relativeShortfall === null ? 0 : 1;
        if (right.relativeShortfall === null) return -1;
        return left.relativeShortfall - right.relativeShortfall;
    });
}

export function rankRosterBuild(
    categories: YahooCategory[],
    teams: YahooRosterBuild['teams'],
    userTeamKey: string
): YahooRosterBuild {
    const observedRanks = rankSeasonCategories(categories, teams);
    const percentiles = categoryRankPercentiles(observedRanks);
    const ranks = observedRanks.filter(({ categoryId }) => (percentiles.get(categoryId)?.size ?? 0) >= 2);

    let measured = 0;
    let complete = teams.every(({ partial }) => !partial);
    const strengths: YahooValues = {};

    for (const { id } of categories) {
        const rank = percentiles.get(id)?.get(userTeamKey);
        strengths[id] = null;
        if (!rank || rank.comparableTeams < 2) {
            complete = false;
            continue;
        }

        strengths[id] = rank.percentile;
        measured++;
        if (rank.comparableTeams !== teams.length) complete = false;
    }

    let coverage: YahooRosterBuild['coverage'] = complete ? 'complete' : 'partial';
    if (measured === 0) coverage = 'unavailable';

    return { strengths, coverage, teams, ranks };
}

export function rosterCategoryRate({ id, key }: YahooCategory, players: YahooProduction[]) {
    if (key === 'fgPct' || key === 'ftPct') {
        const volume = rosterShooting(players, key);
        return volume ? volume.made / volume.attempted : null;
    }

    // Average across the roster so an open slot by itself cannot raise turnover strength.
    const values = players.map((player) => valueFor(player.values, id));
    if (!values.length || !values.every((value) => value !== null)) return null;
    return mean(values);
}
