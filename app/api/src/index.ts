import { buildApp } from './app.ts';
import { yahooAuthFromEnv } from './yahoo/auth/config.ts';

// Cloud Run injects PORT. Local .env keeps API_PORT=3300.
const PORT = readPort('PORT') ?? readPort('API_PORT') ?? 3300;
// Loopback for npm run dev:api. The image sets HOST=0.0.0.0. Do not flip this default.
const HOST = process.env.HOST ?? '127.0.0.1';
const CLIENT_ORIGIN = process.env.CLIENT_ORIGIN ?? 'http://localhost:3000';
const app = await buildApp({
    clientOrigin: CLIENT_ORIGIN,
    yahoo: yahooAuthFromEnv(process.env, CLIENT_ORIGIN),
    logger: true
});

await app.listen({ port: PORT, host: HOST });

function readPort(name: string): number | undefined {
    const raw = process.env[name];
    if (raw === undefined || raw.trim() === '') return undefined;
    const port = Number(raw);
    if (!Number.isInteger(port) || port <= 0) {
        throw new Error(`${name} must be a positive integer, got ${JSON.stringify(raw)}`);
    }
    return port;
}
