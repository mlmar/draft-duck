import {
    compareMatchupCategories,
    draftProfileSchema,
    prepareYahooSwapAdvice,
    rankSeasonCategories
} from '@draft-duck/core';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { YahooSessionError, type YahooAuthOptions } from './auth.ts';
import { YahooLeagueClient, yahooLeagueKeyPattern, yahooPlayerKeyPattern } from './client.ts';
import { YahooLeagueError } from './transport.ts';

const leagueParams = z.object({ leagueKey: z.string().max(32).regex(yahooLeagueKeyPattern) });
const recommendationsBody = z.object({ view: z.enum(['season', 'matchup']), profile: draftProfileSchema });
const playerSearchBody = z.object({ name: z.string().trim().min(2).max(80) });
const playerStatsBody = z.object({
    playerKey: z.string().max(32).regex(yahooPlayerKeyPattern),
    season: z.string().regex(/^\d{4}$/),
    source: z.enum(['season', 'average_season'])
});

type YahooRoutesOptions = Pick<YahooAuthOptions, 'service'> & {
    fetcher?: typeof fetch;
    addDropEnabled: boolean;
};

export async function registerYahooLeagueRoutes(
    app: FastifyInstance,
    { service, fetcher, addDropEnabled }: YahooRoutesOptions
) {
    /** Bind each live read to the authorized session without retaining Yahoo data or credentials. */
    async function signedIn(request: FastifyRequest) {
        if (!service) throw new YahooSessionError(503);

        const accessToken = await service.getYahooAccessToken(request.headers.authorization);
        return new YahooLeagueClient(accessToken, fetcher);
    }

    async function signedInLeague(request: FastifyRequest) {
        const yahoo = await signedIn(request);
        const params = leagueParams.safeParse(request.params);
        if (!params.success) {
            throw new YahooLeagueError(400, 'INVALID_LEAGUE', 'Invalid Yahoo league key.');
        }

        const league = await yahoo.authorize(params.data.leagueKey);
        return { yahoo, league };
    }

    await app.register(
        async (routes) => {
            routes.addHook('onRequest', async (_request, reply) => {
                reply.header('Cache-Control', 'private, no-store');
            });

            routes.setErrorHandler((error, _request, reply) => {
                if (error instanceof YahooLeagueError) {
                    return reply.code(error.statusCode).send({ code: error.code, message: error.message });
                }

                if (error instanceof YahooSessionError) {
                    const code = error.statusCode === 401 ? 'YAHOO_RECONNECT' : 'YAHOO_UNAVAILABLE';
                    return reply.code(error.statusCode).send({ code, message: error.message });
                }

                if (
                    error instanceof Error &&
                    'statusCode' in error &&
                    (error.statusCode === 400 || error.statusCode === 413)
                ) {
                    return reply
                        .code(error.statusCode)
                        .send({ code: 'INVALID_REQUEST', message: 'The Yahoo request is invalid.' });
                }

                // Provider and credential errors can contain request details. Do not return or log the payload.
                return reply
                    .code(503)
                    .send({ code: 'YAHOO_UNAVAILABLE', message: 'Yahoo is temporarily unavailable.' });
            });

            routes.get('/leagues', async (request) => {
                const yahoo = await signedIn(request);
                return { leagues: await yahoo.list() };
            });

            routes.get('/leagues/:leagueKey', async (request) => {
                const { yahoo, league } = await signedInLeague(request);
                return { ...(await yahoo.rosters(league)), addDropEnabled };
            });

            routes.get('/leagues/:leagueKey/season', async (request) => {
                const { yahoo, league } = await signedInLeague(request);
                const season = await yahoo.season(league);
                return { ...season, ranks: rankSeasonCategories(season.categories, season.teams) };
            });

            routes.get('/leagues/:leagueKey/roster-build', async (request) => {
                const { yahoo, league } = await signedInLeague(request);
                return yahoo.rosterBuild(league);
            });

            routes.get('/leagues/:leagueKey/team-lab', async (request) => {
                const { yahoo, league } = await signedInLeague(request);
                return yahoo.teamLab(league);
            });

            routes.post('/leagues/:leagueKey/player-search', { bodyLimit: 2_048 }, async (request) => {
                const { yahoo, league } = await signedInLeague(request);
                const body = playerSearchBody.safeParse(request.body);
                if (!body.success) throw new YahooLeagueError(400, 'INVALID_SEARCH', 'Enter a Yahoo player name.');

                return { players: await yahoo.searchPlayers(league, body.data.name) };
            });

            routes.post('/leagues/:leagueKey/player-stats', { bodyLimit: 2_048 }, async (request) => {
                const { yahoo, league } = await signedInLeague(request);
                const body = playerStatsBody.safeParse(request.body);
                if (!body.success) throw new YahooLeagueError(400, 'INVALID_PLAYER', 'Choose a valid Yahoo player.');

                const { playerKey, season, source } = body.data;
                return yahoo.teamLabPlayerStats(league, playerKey, season, source);
            });

            routes.get('/leagues/:leagueKey/matchup', async (request) => {
                const { yahoo, league } = await signedInLeague(request);
                const matchup = await yahoo.matchup(league, { includeWeeklyRanks: true });
                const results = compareMatchupCategories(matchup.categories, matchup.teams, league.userTeamKey);
                return { ...matchup, results };
            });

            routes.post('/leagues/:leagueKey/recommendations', { bodyLimit: 16_384 }, async (request, reply) => {
                if (!addDropEnabled) {
                    return reply
                        .code(404)
                        .send({ code: 'YAHOO_ADVICE_DISABLED', message: 'Add/drop advice is unavailable.' });
                }

                const body = recommendationsBody.safeParse(request.body);
                if (!body.success) {
                    return reply
                        .code(400)
                        .send({ code: 'INVALID_PROFILE', message: 'Choose a valid draft profile and view.' });
                }

                const { yahoo, league } = await signedInLeague(request);
                const { view, profile } = body.data;
                const userTeamKey = league.userTeamKey;
                if (league.finished) return { recommendations: [], coverage: 'unavailable' };

                // Resolve targets from credited results before reading player stats or scanning availability.
                let season;
                let matchup;
                if (view === 'season') {
                    const credited = await yahoo.season(league);
                    season = { ...credited, ranks: rankSeasonCategories(credited.categories, credited.teams) };
                } else {
                    const credited = await yahoo.matchup(league);
                    matchup = {
                        ...credited,
                        results: compareMatchupCategories(credited.categories, credited.teams, userTeamKey)
                    };
                }

                const advice = prepareYahooSwapAdvice({ view, profile, userTeamKey, season, matchup });
                if ('result' in advice) return advice.result;
                return advice.recommend(await yahoo.swaps(league));
            });
        },
        { prefix: '/yahoo' }
    );
}
