import type { FastifyInstance } from 'fastify';
import { rankRequestSchema, rankWithDataModeSignals, type PlayerUniverses } from '@draft-duck/core';

export async function registerRankingRoutes(
    app: FastifyInstance,
    { playerUniverses }: { playerUniverses: PlayerUniverses }
) {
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
}
