import { createHash } from 'node:crypto';
import { buildApp } from '../src/app.ts';
import { createYahooAuthService } from '../src/yahoo/auth/service.ts';
import type { YahooOAuthProvider } from '../src/yahoo/auth/oauth-provider.ts';
import { YahooTestStore } from './yahoo-fixtures.ts';
import { yahooLeagueFixture } from './yahoo-league-fixtures.ts';

const port = Number(process.env.YAHOO_STUB_PORT ?? '3300');
const teamUrl = new URL('team', process.env.CLIENT_APP_URL ?? 'http://localhost:3000/draft-duck/');
const callbackUrl = new URL(`http://127.0.0.1:${port}/auth/yahoo/callback`);
const consentUrl = new URL(`http://localhost:${port}/__stub/yahoo/consent`);
const authorizations = new Map<string, string>();

const provider: YahooOAuthProvider = {
    authorizationUrl({ state, challenge }) {
        authorizations.set(state, challenge);
        const url = new URL(consentUrl);
        url.searchParams.set('state', state);
        return url;
    },
    async exchangeCode({ code, verifier }) {
        const [mode, state] = code.split('.');
        const challenge = createHash('sha256').update(verifier).digest('base64url');
        if (!state || authorizations.get(state) !== challenge) throw new Error('Invalid stub challenge');
        authorizations.delete(state);

        return { accessToken: `stub:${mode}`, refreshToken: 'stub-refresh', accessExpiresAt: Date.now() + 3_600_000 };
    },
    async refresh() {
        throw new Error('Stub credentials should not need provider refresh');
    }
};

const service = createYahooAuthService({ store: new YahooTestStore(), provider, encryptionKey: Buffer.alloc(32, 1) });
const app = await buildApp({
    clientOrigin: teamUrl.origin,
    yahoo: { service, teamUrl },
    yahooAddDropEnabled: process.env.YAHOO_STUB_ADD_DROP === '1',
    async yahooFetch(input, init) {
        const url = new URL(String(input));
        const bearer = new Headers(init?.headers).get('Authorization');
        if (url.origin !== 'https://fantasysports.yahooapis.com' || !bearer?.startsWith('Bearer stub:')) {
            return new Response(null, { status: 401 });
        }

        return yahooLeagueFixture(url.pathname.replace('/fantasy/v2/', ''), {
            empty: bearer === 'Bearer stub:empty',
            previousSeasons: true,
            singleCurrentLeague: bearer === 'Bearer stub:single' || bearer === 'Bearer stub:unsupported',
            format: bearer === 'Bearer stub:unsupported' && url.pathname.includes('/461.l.1200/') ? 'point' : undefined,
            currentGameKey: bearer === 'Bearer stub:previous' ? '469' : undefined,
            additionalPair: 'same-week',
            populatePeerRosters: true,
            missingRosterSample: bearer === 'Bearer stub:partial'
        });
    }
});

app.get<{ Querystring: { state?: string } }>('/__stub/yahoo/consent', async (request, reply) => {
    const state = request.query.state;
    if (!state || !authorizations.has(state)) return reply.code(400).send('Unknown stub authorization');

    const returnUrl = (result: { code: string } | { error: string }) => {
        const url = new URL(callbackUrl);
        url.search = new URLSearchParams({ state, ...result }).toString();
        return url.href.replaceAll('&', '&amp;');
    };

    return reply.type('text/html')
        .send(`<!doctype html><html lang="en"><meta charset="utf-8"><title>Stub Yahoo consent</title>
        <h1>Stub Yahoo consent</h1>
        <a href="${returnUrl({ code: `leagues.${state}` })}">Allow</a>
        <a href="${returnUrl({ code: `single.${state}` })}">Allow with one current league</a>
        <a href="${returnUrl({ code: `unsupported.${state}` })}">Allow with an unsupported current league</a>
        <a href="${returnUrl({ code: `previous.${state}` })}">Allow with previous leagues only</a>
        <a href="${returnUrl({ code: `empty.${state}` })}">Allow without leagues</a>
        <a href="${returnUrl({ code: `partial.${state}` })}">Allow with missing roster stats</a>
        <a href="${returnUrl({ error: 'access_denied' })}">Deny</a></html>`);
});

await app.listen({ port, host: '127.0.0.1' });
console.log(`Yahoo OAuth stub listening on port ${port}`);
