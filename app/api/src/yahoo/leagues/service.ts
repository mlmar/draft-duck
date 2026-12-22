import { leagueHistory } from './history.ts';
import { currentRosterBuild, teamLab } from './roster.ts';
import type { YahooSeasonStatSource } from '@draft-duck/core';
import { swaps } from './swaps.ts';
import {
    compareMatchupCategories,
    prepareYahooSwapAdvice,
    rankSeasonCategories,
    type DraftProfile,
    type YahooAnalysisView,
    type YahooRecommendations
} from '@draft-duck/core';
import { YahooLeagueClient } from '../provider/client.ts';
import type { MemberLeague } from '../provider/categories.ts';

async function seasonResults(yahoo: YahooLeagueClient, league: MemberLeague) {
    const season = await yahoo.season(league);
    return { ...season, ranks: rankSeasonCategories(season.categories, season.teams) };
}

async function matchupResults(yahoo: YahooLeagueClient, league: MemberLeague, includeWeeklyRanks: boolean) {
    const { categoryWinners, ...matchup } = await yahoo.matchup(league, { includeWeeklyRanks });
    const results = compareMatchupCategories(matchup.categories, matchup.teams, league.userTeamKey, categoryWinners);
    return { ...matchup, results };
}

async function recommendations(
    yahoo: YahooLeagueClient,
    league: MemberLeague,
    { view, profile }: { view: YahooAnalysisView; profile: DraftProfile }
): Promise<YahooRecommendations> {
    const userTeamKey = league.userTeamKey;
    if (league.finished) return { recommendations: [], coverage: 'unavailable' };

    // Resolve targets from credited results before reading player stats or scanning availability.
    const season = view === 'season' ? await seasonResults(yahoo, league) : undefined;
    const matchup = view === 'matchup' ? await matchupResults(yahoo, league, false) : undefined;
    const advice = prepareYahooSwapAdvice({ view, profile, userTeamKey, season, matchup });
    if ('result' in advice) return advice.result;
    return advice.recommend(await swaps(yahoo, league));
}

/** Share one deadline and one membership check across all reads for this request. */
export function leagueService(
    accessToken: string,
    fetcher: typeof fetch | undefined,
    signal: AbortSignal,
    authorization: string
) {
    const yahoo = new YahooLeagueClient(accessToken, fetcher, signal);
    return {
        list: () => yahoo.list(),
        async authorize(leagueKey: string) {
            const league = await yahoo.authorize(leagueKey);

            const history = leagueHistory(yahoo, league, authorization);
            return {
                history,
                rosters: () => yahoo.rosters(league),
                season: () => seasonResults(yahoo, league),
                matchup: () => matchupResults(yahoo, league, true),
                rosterBuild: async () => (await currentRosterBuild(yahoo, league)).actual,
                teamLab: () => teamLab(yahoo, league),
                search: (name: string) => yahoo.searchPlayers(league, name),
                stats: (playerKey: string, season: string, source: YahooSeasonStatSource) =>
                    yahoo.teamLabPlayerStats(league, playerKey, season, source),
                advice: (input: { view: YahooAnalysisView; profile: DraftProfile }) =>
                    recommendations(yahoo, league, input)
            };
        }
    };
}
