import cors from '@fastify/cors';
import Fastify from 'fastify';
import { type YahooAuthOptions } from './yahoo/auth/service.ts';
import { registerYahooLeagueRoutes } from './yahoo/leagues/routes.ts';
import { registerYahooAuthRoutes } from './yahoo/auth/routes.ts';
import { registerRankingRoutes } from './rankings/routes.ts';
import { loadPlayerUniverses } from './rankings/datasets.ts';
import { serializeRequest } from './http/logging.ts';

// Keep app construction independent of the listening socket for injection tests.
export async function buildApp({
    clientOrigin,
    yahoo = {},
    yahooFetch,
    // Production leaves advice disabled. Fixtures can exercise it without enabling Yahoo transactions.
    yahooAddDropEnabled = false,
    logger = false
}: {
    clientOrigin: string;
    yahoo?: YahooAuthOptions;
    yahooFetch?: typeof fetch;
    yahooAddDropEnabled?: boolean;
    logger?: boolean;
}) {
    const playerUniverses = await loadPlayerUniverses();

    const app = Fastify({
        logger: logger && {
            serializers: {
                req: serializeRequest
            }
        }
    });

    await app.register(cors, { origin: clientOrigin, methods: ['GET', 'HEAD', 'POST', 'DELETE'] });

    app.get('/health', async () => ({ ok: true as const }));
    await app.register(registerRankingRoutes, { playerUniverses });

    await registerYahooAuthRoutes(app, yahoo);
    await registerYahooLeagueRoutes(app, {
        service: yahoo.service,
        fetcher: yahooFetch,
        addDropEnabled: yahooAddDropEnabled
    });
    return app;
}
