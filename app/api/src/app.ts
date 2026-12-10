import cors from '@fastify/cors';
import Fastify, { type FastifyRequest } from 'fastify';
import {
    rankRequestSchema,
    rankWithDataModeSignals,
    type DataMode,
    type PlayerSeason,
    type PlayerStatsProvider
} from '@draft-duck/core';
import { CsvProvider } from '@draft-duck/core/csv';
import { fileURLToPath } from 'node:url';
import { registerYahooAuthRoutes, type YahooAuthOptions } from './yahoo/auth.ts';
import { registerYahooLeagueRoutes } from './yahoo/routes.ts';

export async function buildApp({
    clientOrigin,
    yahoo = {},
    yahooFetch,
    yahooAddDropEnabled = false,
    logger = false
}: {
    clientOrigin: string;
    yahoo?: YahooAuthOptions;
    yahooFetch?: typeof fetch;
    yahooAddDropEnabled?: boolean;
    logger?: boolean;
}) {
    const dataPaths = {
        perGame: process.env.CSV_PATH ?? fileURLToPath(new URL('../../data/25_26_per_game.csv', import.meta.url)),
        per36: fileURLToPath(new URL('../../data/25_26_per_36.csv', import.meta.url)),
        totals: fileURLToPath(new URL('../../data/25_26_totals.csv', import.meta.url))
    };

    // Load the static CSVs once per boot.
    const providers: Record<keyof typeof dataPaths, PlayerStatsProvider> = {
        perGame: new CsvProvider(dataPaths.perGame),
        per36: new CsvProvider(dataPaths.per36),
        totals: new CsvProvider(dataPaths.totals)
    };
    const playerUniverses = Object.fromEntries(
        await Promise.all(Object.entries(providers).map(async ([mode, provider]) => [mode, await provider.load()]))
    ) as Record<DataMode, PlayerSeason[]>;

    const app = Fastify({
        logger: logger && {
            serializers: {
                req(request: FastifyRequest) {
                    // OAuth navigation carries one-time proof material in the request URL.
                    let url = request.url;
                    if (url.startsWith('/auth/yahoo/')) url = url.split('?')[0] ?? '/auth/yahoo';
                    if (url.startsWith('/yahoo/')) {
                        // League keys belong to private Yahoo accounts and are unnecessary for request logs.
                        url = (url.split('?')[0] ?? '/yahoo').replace(/^(\/yahoo\/leagues\/)[^/]+/, '$1:leagueKey');
                    }
                    return { method: request.method, url, hostname: request.host, remoteAddress: request.ip };
                }
            }
        }
    });

    await app.register(cors, { origin: clientOrigin, methods: ['GET', 'HEAD', 'POST', 'DELETE'] });

    app.get('/health', async () => ({ ok: true as const }));
    app.get('/players', async () => ({ players: playerUniverses.perGame }));
    app.post('/rank', async (request, reply) => {
        const parsed = rankRequestSchema.safeParse(request.body);
        if (!parsed.success) {
            // Keep a field-level path for each unknown category in a sparse profile map.
            const issues = parsed.error.issues.flatMap((issue): typeof parsed.error.issues => {
                if (issue.code !== 'unrecognized_keys') return [issue];
                return issue.keys.map((key) => ({ ...issue, keys: [key], path: [...issue.path, key] }));
            });
            return reply.code(400).send({ error: 'Invalid rank request', issues });
        }
        return { players: rankWithDataModeSignals(playerUniverses, parsed.data.profile) };
    });

    await registerYahooAuthRoutes(app, yahoo);
    await registerYahooLeagueRoutes(app, {
        service: yahoo.service,
        fetcher: yahooFetch,
        addDropEnabled: yahooAddDropEnabled
    });
    return app;
}
