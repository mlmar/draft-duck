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

const CACHE_LIMIT = 256;
const CACHE_LIFETIME_MS = 5 * 60 * 1000;
const WEEKS_PER_BATCH = 3;

type HistoricalWeek = YahooMatchup & { scheduled?: Set<string> };

// Reuse only completed scoreboards after fresh membership authorization. Never cache credentials or in-flight reads.
const cache = new Map<string, { expires: number; data: HistoricalWeek }>();

/** Share completed scoreboards across matchup, series and season reads for an authorized league. */
export function leagueHistory(yahoo: YahooLeagueClient, league: MemberLeague, authorization: string) {
    const { weeks = [], categories, userTeamKey } = league;
    const session = createHash('sha256').update(authorization).digest('hex');

    async function readWeek(week: number): Promise<HistoricalWeek> {
        if (!weeks.includes(week)) throw new YahooLeagueError(400, 'INVALID_WEEK', 'Choose a completed scoring week.');

        const key = JSON.stringify([session, userTeamKey, categories, week]);
        const cached = cache.get(key);
        if (cached && cached.expires > Date.now()) return cached.data;

        const { categoryWinners, ...matchup } = await yahoo.matchup(league, { week, includeWeeklyRanks: true });
        const results = compareMatchupCategories(categories, matchup.teams, userTeamKey, categoryWinners);
        const data = { ...matchup, results };

        // Entries share a lifetime, so evict the oldest first until the new result fits.
        for (const [id, entry] of cache) {
            if (entry.expires <= Date.now() || cache.size >= CACHE_LIMIT) cache.delete(id);
            else break;
        }

        cache.set(key, { expires: Date.now() + CACHE_LIFETIME_MS, data });
        return data;
    }

    async function through(last: number) {
        const completed = weeks.filter((week) => week <= last);
        const rows: HistoricalWeek[] = [];

        // Bound concurrent reads under the shared provider deadline.
        for (let i = 0; i < completed.length; i += WEEKS_PER_BATCH) {
            const batch = completed.slice(i, i + WEEKS_PER_BATCH);
            const results = await Promise.all(batch.map(readWeek));
            rows.push(...results);
        }

        return rows;
    }

    return {
        async read(week: number) {
            // The schedule is internal evidence for byes, not part of the matchup response.
            const { scheduled, ...matchup } = await readWeek(week);
            return matchup;
        },

        /** Count only earlier meetings when the calendar accounts for the full interval. */
        async series(week?: number) {
            const selected = week ? await readWeek(week) : await yahoo.matchup(league);
            const opponent = selected.teams.find((team) => team.teamKey !== userTeamKey);

            if (!opponent || !selected.week || !league.startWeek || !league.weeks) return null;

            // The first live scoreboard must match the opening week even when no history exists.
            const expected = league.finished ? weeks.at(-1) : league.startWeek + weeks.length;
            if (!week && selected.week !== expected) return null;

            const prior = await through(selected.week - 1);
            if (prior.some((row) => !row.teams.length && !row.hasBye)) return null;

            return seasonSeries(prior, opponent.teamKey, userTeamKey);
        },

        async season(week: number) {
            // Validate the cutoff before fetching earlier weeks. The batch reuses the cached cutoff.
            await readWeek(week);
            const history = await through(week);
            const teams = seasonThrough(
                categories,
                history.map((row) => row.weeklyRanks?.teams ?? []),
                history.map((row) => row.scheduled)
            );

            // An omitted pairing can leave every remaining line complete even without a league size.
            const coverage = getYahooCoverage(categories, teams);
            const incompleteWeek = history.some(
                ({ weeklyRanks }) => weeklyRanks?.coverage !== 'complete' || weeklyRanks.teams.length !== teams.length
            );
            const missingTeams = league.expectedTeams !== null && teams.length !== league.expectedTeams;
            const partial = coverage === 'complete' && (incompleteWeek || missingTeams);

            return {
                categories,
                teams,
                ranks: rankSeasonCategories(categories, teams),
                coverage: partial ? 'partial' : coverage
            };
        }
    };
}
