import {
    compareMatchupCategories,
    draftProfileSchema,
    rankSeasonCategories,
    recommendYahooSwaps
} from '@draft-duck/core';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { YahooSessionError, type YahooAuthOptions } from './auth.ts';
import { YahooLeagueClient, YahooLeagueError, yahooLeagueKeyPattern } from './client.ts';

const leagueParams = z.object({ leagueKey: z.string().max(32).regex(yahooLeagueKeyPattern) });
const recommendationsBody = z.object({ view: z.enum(['season', 'matchup']), profile: draftProfileSchema });

type YahooRoutesOptions = Pick<YahooAuthOptions, 'service'> & { fetcher?: typeof fetch };

export async function registerYahooLeagueRoutes(app: FastifyInstance, { service, fetcher }: YahooRoutesOptions) {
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
                return yahoo.rosters(league);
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

            routes.get('/leagues/:leagueKey/matchup', async (request) => {
                const { yahoo, league } = await signedInLeague(request);
                const matchup = await yahoo.matchup(league);
                const results = compareMatchupCategories(matchup.categories, matchup.teams, league.userTeamKey);
                return { ...matchup, results };
            });

            routes.post('/leagues/:leagueKey/recommendations', { bodyLimit: 16_384 }, async (request, reply) => {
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

                // Check credited coverage before scanning availability. Without a target comparison there is no advice.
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

                if (season?.coverage === 'unavailable' || matchup?.coverage === 'unavailable') {
                    return { recommendations: [], coverage: 'unavailable' };
                }

                const { roster, pickups, drops, availabilityComplete, isEligiblePair } = await yahoo.swaps(league);
                return recommendYahooSwaps({
                    view,
                    profile,
                    userTeamKey,
                    season,
                    matchup,
                    roster,
                    pickups,
                    drops,
                    availabilityComplete,
                    isEligiblePair
                });
            });
        },
        { prefix: '/yahoo' }
    );
}
