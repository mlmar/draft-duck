import { YahooLeagueError } from '../errors.ts';

import { leagueParams, playerSearchBody, playerStatsBody, recommendationsBody } from '@draft-duck/core';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import { YahooSessionError, type YahooAuthOptions } from '../auth/service.ts';

import { leagueService } from './service.ts';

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
        return leagueService(accessToken, fetcher, request.signal, request.headers.authorization ?? '');
    }

    async function signedInLeague(request: FastifyRequest) {
        const yahoo = await signedIn(request);
        const params = leagueParams.safeParse(request.params);
        if (!params.success) {
            throw new YahooLeagueError(400, 'INVALID_LEAGUE', 'Invalid Yahoo league key.');
        }

        return yahoo.authorize(params.data.leagueKey);
    }

    // Absence selects the live view. Reject repeated or malformed values before checking the calendar.
    function requestedWeek(request: FastifyRequest) {
        const { week } = request.query as { week?: unknown };
        if (week === undefined) return;

        if (typeof week !== 'string' || !/^[1-9]\d?$/.test(week)) {
            throw new YahooLeagueError(400, 'INVALID_WEEK', 'Invalid scoring week.');
        }

        return Number(week);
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
                const league = await signedInLeague(request);
                return { ...(await league.rosters()), addDropEnabled };
            });

            routes.get('/leagues/:leagueKey/season', async (request) => {
                const league = await signedInLeague(request);
                const week = requestedWeek(request);
                return week ? league.history.season(week) : league.season();
            });

            routes.get('/leagues/:leagueKey/roster-build', async (request) => {
                const league = await signedInLeague(request);
                return league.rosterBuild();
            });

            routes.get('/leagues/:leagueKey/team-lab', async (request) => {
                const league = await signedInLeague(request);
                return league.teamLab();
            });

            routes.post('/leagues/:leagueKey/player-search', { bodyLimit: 2_048 }, async (request) => {
                const league = await signedInLeague(request);
                const body = playerSearchBody.safeParse(request.body);
                if (!body.success) throw new YahooLeagueError(400, 'INVALID_SEARCH', 'Enter a Yahoo player name.');

                return { players: await league.search(body.data.name) };
            });

            routes.post('/leagues/:leagueKey/player-stats', { bodyLimit: 2_048 }, async (request) => {
                const league = await signedInLeague(request);
                const body = playerStatsBody.safeParse(request.body);
                if (!body.success) throw new YahooLeagueError(400, 'INVALID_PLAYER', 'Choose a valid Yahoo player.');

                const { playerKey, season, source } = body.data;
                return league.stats(playerKey, season, source);
            });

            routes.get('/leagues/:leagueKey/matchup', async (request) => {
                const league = await signedInLeague(request);
                const week = requestedWeek(request);
                return week ? league.history.read(week) : league.matchup();
            });

            routes.get('/leagues/:leagueKey/series', async (request) => {
                const league = await signedInLeague(request);
                return league.history.series(requestedWeek(request));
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

                const league = await signedInLeague(request);
                return league.advice(body.data);
            });
        },
        { prefix: '/yahoo' }
    );
}
