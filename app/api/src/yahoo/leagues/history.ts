import { createHash } from 'node:crypto';
import {
    compareMatchupCategories,
    rankSeasonCategories,
    seasonSeries,
    seasonThrough,
    type YahooMatchup
} from '@draft-duck/core';
import { YahooLeagueError } from '../errors.ts';
import type { MemberLeague } from '../provider/categories.ts';
import type { YahooLeagueClient } from '../provider/client.ts';
import { getYahooCoverage } from '../provider/scoreboards.ts';

// Reuse only completed scoreboards after fresh membership authorization. Never cache credentials or in-flight reads.
const cache = new Map<string, { expires: number; data: YahooMatchup }>();

export function leagueHistory(yahoo: YahooLeagueClient, league: MemberLeague, authorization: string) {
    const { weeks = [], categories, userTeamKey } = league;
    const session = createHash('sha256').update(authorization).digest('hex');

    async function read(week: number): Promise<YahooMatchup> {
        if (!weeks.includes(week)) throw new YahooLeagueError(400, 'INVALID_WEEK', 'Choose a completed scoring week.');
        const key = JSON.stringify([session, userTeamKey, categories, week]);
        const cached = cache.get(key);
        if (cached && cached.expires > Date.now()) return cached.data;

        const { categoryWinners, ...matchup } = await yahoo.matchup(league, { week, includeWeeklyRanks: true });
        const results = compareMatchupCategories(categories, matchup.teams, userTeamKey);
        // Official outcomes can reflect Yahoo tiebreaks or minimum attempts that rounded totals cannot establish.
        for (const result of results) {
            const winner = categoryWinners?.get(result.categoryId);
            if (winner === undefined) continue;
            if (winner === null) result.outcome = 'tied';
            else result.outcome = winner === userTeamKey ? 'ahead' : 'behind';
        }

        const data = { ...matchup, results };

        for (const [id, entry] of cache) {
            if (entry.expires <= Date.now() || cache.size >= 256) cache.delete(id);
            else break;
        }

        cache.set(key, { expires: Date.now() + 300000, data });
        return data;
    }

    async function through(last: number) {
        const completed = weeks.filter((week) => week <= last);
        const rows: YahooMatchup[] = [];
        // Bound concurrent reads under the shared provider deadline.
        for (let i = 0; i < completed.length; i += 3) {
            rows.push(...(await Promise.all(completed.slice(i, i + 3).map(read))));
        }
        return rows;
    }

    return {
        read,
        async series(week?: number) {
            const selected = week ? await read(week) : await yahoo.matchup(league);
            const opponent = selected.teams.find((team) => team.teamKey !== userTeamKey);
            const lastWeek = weeks.at(-1);
            if (
                !opponent ||
                !selected.week ||
                !league.weeks ||
                (!week && lastWeek !== undefined && lastWeek + 1 !== selected.week)
            ) {
                return null;
            }

            const prior = await through(selected.week - 1);
            if (prior.some((row) => !row.teams.length && !row.hasBye)) return null;

            return seasonSeries(prior, opponent.teamKey, userTeamKey);
        },
        async season(week: number) {
            await read(week);
            const history = await through(week);
            const teams = seasonThrough(
                categories,
                history.map((row) => row.weeklyRanks?.teams ?? []),
                new Set(history.flatMap((row, index) => (row.hasBye ? [index] : [])))
            );
            const coverage = getYahooCoverage(categories, teams);
            const missing =
                history.some((row) => row.weeklyRanks?.teams.length !== teams.length) ||
                (league.expectedTeams !== null && teams.length !== league.expectedTeams);
            return {
                categories,
                teams,
                ranks: rankSeasonCategories(categories, teams),
                coverage: missing && coverage === 'complete' ? 'partial' : coverage
            };
        }
    };
}
