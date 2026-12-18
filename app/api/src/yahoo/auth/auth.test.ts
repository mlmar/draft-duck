import assert from 'node:assert/strict';
import { createHash, randomBytes } from 'node:crypto';
import { test, type TestContext } from 'node:test';
import { YahooTestStore } from '../../../test/yahoo-fixtures.ts';
import { buildApp } from '../../app.ts';
import { createYahooAuthService } from './service.ts';
import { yahooAuthFromEnv } from './config.ts';
import { createYahooOAuthProvider, YahooInvalidGrant, type YahooOAuthProvider } from './oauth-provider.ts';
import { createYahooTokenStore } from './token-store.ts';

const clientOrigin = 'https://example.test';
const teamUrl = new URL('/draft-duck/team', clientOrigin);
const digest = (value: string) => createHash('sha256').update(value).digest('base64url');
const token = () => randomBytes(32).toString('base64url');

async function fixture(t: TestContext, options: Partial<YahooOAuthProvider> = {}) {
    const store = new YahooTestStore();
    const accessTokens: string[] = [];
    const provider: YahooOAuthProvider = {
        authorizationUrl({ state, challenge }) {
            const url = new URL('https://yahoo.example.test/authorize');
            url.search = new URLSearchParams({
                state,
                code_challenge: challenge,
                code_challenge_method: 'S256'
            }).toString();
            return url;
        },
        async exchangeCode() {
            return {
                accessToken: 'fixture-access',
                refreshToken: 'fixture-refresh',
                accessExpiresAt: Date.now() + 3_600_000
            };
        },
        async refresh() {
            throw new Error('Unexpected fixture refresh');
        },
        ...options
    };
    const encryptionKey = Buffer.alloc(32, 7);
    const service = createYahooAuthService({ store, provider, encryptionKey });
    const otherInstance = createYahooAuthService({ store, provider, encryptionKey });
    const app = await buildApp({ clientOrigin, yahoo: { service, teamUrl, secureCookies: true } });
    t.after(() => app.close());

    app.get('/stub/yahoo/leagues', async (request) => {
        const access = await service.getYahooAccessToken(request.headers.authorization);
        accessTokens.push(access);
        return { leagues: [] };
    });
    app.get('/other-instance/leagues', async (request) => {
        const access = await otherInstance.getYahooAccessToken(request.headers.authorization);
        accessTokens.push(access);
        return { leagues: [] };
    });

    async function start(claim = token()) {
        const response = await app.inject({ url: '/auth/yahoo/start', query: { claim: digest(claim) } });
        assert.equal(response.statusCode, 302);
        const setCookie = response.headers['set-cookie'];
        assert.equal(typeof setCookie, 'string');
        assert.match(String(setCookie), /Max-Age=600; Path=\/auth\/yahoo\/callback; HttpOnly; SameSite=Lax; Secure/);
        assert.equal(response.headers['cache-control'], 'no-store');
        assert.equal(response.headers['referrer-policy'], 'no-referrer');

        const redirect = new URL(response.headers.location!);
        const state = redirect.searchParams.get('state');
        const challenge = redirect.searchParams.get('code_challenge');
        assert.ok(state && challenge);
        assert.equal(redirect.searchParams.get('code_challenge_method'), 'S256');

        return { claim, state, challenge, cookie: String(setCookie).split(';')[0]! };
    }

    async function callback(state: string, cookie?: string, query: Record<string, string> = { code: 'fixture-code' }) {
        const response = await app.inject({
            url: '/auth/yahoo/callback',
            query: { state, ...query },
            headers: cookie ? { cookie } : {}
        });
        assert.equal(response.statusCode, 302);
        const redirect = new URL(response.headers.location!);
        assert.equal(redirect.origin, clientOrigin);
        assert.equal(redirect.pathname, '/draft-duck/team');
        assert.equal(redirect.search, '');
        return new URLSearchParams(redirect.hash.slice(1));
    }

    function redeem(ticket: string, claim: string) {
        return app.inject({ method: 'POST', url: '/auth/yahoo/session', payload: { ticket, claim } });
    }

    async function signIn() {
        const attempt = await start();
        const result = await callback(attempt.state, attempt.cookie);
        const ticket = result.get('yahooTicket');
        assert.ok(ticket);
        const response = await redeem(ticket, attempt.claim);
        assert.equal(response.statusCode, 200);
        const { bearer } = response.json<{ bearer: string }>();
        return { authorization: `Bearer ${bearer}` };
    }

    return { app, store, accessTokens, start, callback, redeem, signIn };
}

test('keeps the CSV routes public when Yahoo or Supabase is unavailable', async (t) => {
    const yahoo = yahooAuthFromEnv({ CLIENT_APP_URL: `${clientOrigin}/draft-duck/` }, clientOrigin);
    const app = await buildApp({ clientOrigin, yahoo });
    t.after(() => app.close());

    const health = await app.inject({ url: '/health' });
    const players = await app.inject({ url: '/players' });
    const rank = await app.inject({
        method: 'POST',
        url: '/rank',
        payload: { profile: { leagueSize: 12, draftRounds: 13, draftType: 'snake', enabledCats: ['pts'] } }
    });

    assert.deepEqual(health.json(), { ok: true });
    assert.equal(players.statusCode, 200);
    assert.ok(players.json().players.length > 100);
    assert.equal(rank.statusCode, 200);
    assert.ok(rank.json().players.length > 100);

    const auth = await app.inject({ url: '/auth/yahoo/start', query: { claim: digest(token()) } });
    assert.equal(auth.headers.location, `${teamUrl.href}#yahooError=unavailable`);
    assert.equal((await app.inject({ method: 'POST', url: '/auth/yahoo/session', payload: {} })).statusCode, 503);
    assert.deepEqual(yahooAuthFromEnv({ CLIENT_APP_URL: 'https://elsewhere.test/' }, clientOrigin), {});

    const preflight = await app.inject({
        method: 'OPTIONS',
        url: '/auth/yahoo/session',
        headers: {
            origin: clientOrigin,
            'access-control-request-method': 'DELETE',
            'access-control-request-headers': 'authorization'
        }
    });
    assert.equal(preflight.statusCode, 204);
    assert.equal(preflight.headers['access-control-allow-origin'], clientOrigin);
    assert.match(String(preflight.headers['access-control-allow-methods']), /\bDELETE\b/);
    assert.equal(preflight.headers['access-control-allow-headers'], 'authorization');
});

test('requires state and the callback cookie, then releases a ticket once to the initiating tab', async (t) => {
    let verifier: string | undefined;
    const { app, store, start, callback, redeem } = await fixture(t, {
        async exchangeCode(input) {
            verifier = input.verifier;
            return {
                accessToken: 'fixture-access',
                refreshToken: 'fixture-refresh',
                accessExpiresAt: Date.now() + 3_600_000
            };
        }
    });
    const attempt = await start();
    const other = await start();
    assert.notEqual(attempt.cookie.split('=')[0], other.cookie.split('=')[0]);

    assert.equal((await callback(attempt.state)).get('yahooError'), 'expired');
    assert.equal((await callback(other.state, attempt.cookie)).get('yahooError'), 'expired');
    assert.equal(verifier, undefined);

    const callbacks = await Promise.all([
        callback(attempt.state, attempt.cookie),
        callback(attempt.state, attempt.cookie)
    ]);
    const ticket = callbacks.find((result) => result.has('yahooTicket'))?.get('yahooTicket');
    assert.ok(ticket && verifier);
    assert.equal(callbacks.filter((result) => result.has('yahooTicket')).length, 1);
    assert.equal(digest(verifier), attempt.challenge);
    assert.equal(store.sessions.size, 1);

    assert.equal((await app.inject({ url: '/stub/yahoo/leagues' })).statusCode, 401);
    assert.equal((await redeem(ticket, other.claim)).statusCode, 401);
    const exchanges = await Promise.all([redeem(ticket, attempt.claim), redeem(ticket, attempt.claim)]);
    assert.deepEqual(exchanges.map((response) => response.statusCode).sort(), [200, 401]);

    const success = exchanges.find((response) => response.statusCode === 200)!;
    const { bearer, expiresAt } = success.json<{ bearer: string; expiresAt: string }>();
    const record = [...store.sessions.values()][0]!;
    assert.deepEqual(Object.keys(success.json()).sort(), ['bearer', 'expiresAt']);
    assert.match(bearer, /^[A-Za-z0-9_-]{43}$/);
    assert.equal(record.bearerHash, digest(bearer));
    assert.equal(record.expiresAt, expiresAt);
    assert.match(record.tokenCiphertext, /^v1\./);
    assert.doesNotMatch(record.tokenCiphertext, /fixture-access|fixture-refresh/);

    const leagues = await app.inject({ url: '/stub/yahoo/leagues', headers: { authorization: `Bearer ${bearer}` } });
    assert.deepEqual(leagues.json(), { leagues: [] });
});

test('distinguishes denial from expiry and preserves an active session past ticket expiry', async (t) => {
    const { app, store, start, callback, redeem, signIn } = await fixture(t);
    const denied = await start();
    assert.equal((await callback(denied.state, denied.cookie, { error: 'access_denied' })).get('yahooError'), 'denied');
    assert.equal(store.sessions.size, 0);

    const stale = await start();
    const unclaimed = await start();
    const ticket = (await callback(unclaimed.state, unclaimed.cookie)).get('yahooTicket');
    assert.ok(ticket);
    const headers = await signIn();

    store.advance(120_001);
    assert.equal((await redeem(ticket, unclaimed.claim)).statusCode, 401);
    await store.pruneExpired();
    assert.equal((await app.inject({ url: '/stub/yahoo/leagues', headers })).statusCode, 200);

    store.advance(600_000);
    assert.equal((await callback(stale.state, stale.cookie)).get('yahooError'), 'expired');
    store.advance(86_400_000);
    assert.equal((await app.inject({ url: '/stub/yahoo/leagues', headers })).statusCode, 401);
});

test('serializes refresh and persists the rotated token for the next request', async (t) => {
    t.mock.timers.enable({ apis: ['Date'], now: Date.now() });
    const refreshTokens: string[] = [];
    let releaseRefresh!: () => void;
    let signalRefresh!: () => void;
    let signalContention!: () => void;
    const started = new Promise<void>((resolve) => {
        signalRefresh = resolve;
    });
    const released = new Promise<void>((resolve) => {
        releaseRefresh = resolve;
    });
    const contention = new Promise<void>((resolve) => {
        signalContention = resolve;
    });

    const { app, store, accessTokens, signIn } = await fixture(t, {
        async exchangeCode() {
            return { accessToken: 'expired-access', refreshToken: 'first-refresh', accessExpiresAt: Date.now() - 1 };
        },
        async refresh(current) {
            refreshTokens.push(current);
            if (current === 'first-refresh') {
                signalRefresh();
                await released;
            }
            return {
                accessToken: 'refreshed-access',
                refreshToken: 'rotated-refresh',
                accessExpiresAt: Date.now() + 3_600_000
            };
        }
    });
    const headers = await signIn();
    const acquire = store.acquireRefresh.bind(store);
    t.mock.method(store, 'acquireRefresh', async (...args: Parameters<typeof acquire>) => {
        const acquired = await acquire(...args);
        if (!acquired) signalContention();
        return acquired;
    });

    const first = app.inject({ url: '/stub/yahoo/leagues', headers }).then((response) => response);
    await started;
    const competing = app.inject({ url: '/other-instance/leagues', headers }).then((response) => response);
    await contention;
    releaseRefresh();
    const responses = await Promise.all([first, competing]);

    assert.deepEqual(
        responses.map((response) => response.statusCode),
        [200, 200]
    );
    assert.deepEqual(refreshTokens, ['first-refresh']);
    assert.deepEqual(accessTokens, ['refreshed-access', 'refreshed-access']);
    assert.equal([...store.sessions.values()][0]?.lease, undefined);

    t.mock.timers.tick(3_600_001);
    assert.equal((await app.inject({ url: '/stub/yahoo/leagues', headers })).statusCode, 200);
    assert.deepEqual(refreshTokens, ['first-refresh', 'rotated-refresh']);
});

test('a refresh finishing after sign-out cannot recreate the session', async (t) => {
    let releaseRefresh!: () => void;
    let signalRefresh!: () => void;
    const started = new Promise<void>((resolve) => {
        signalRefresh = resolve;
    });
    const released = new Promise<void>((resolve) => {
        releaseRefresh = resolve;
    });

    const { app, store, signIn } = await fixture(t, {
        async exchangeCode() {
            return { accessToken: 'expired-access', refreshToken: 'fixture-refresh', accessExpiresAt: Date.now() - 1 };
        },
        async refresh() {
            signalRefresh();
            await released;
            return { accessToken: 'late-access', accessExpiresAt: Date.now() + 3_600_000 };
        }
    });
    const headers = await signIn();
    const read = app.inject({ url: '/stub/yahoo/leagues', headers }).then((response) => response);
    await started;
    const signedOut = await app.inject({ method: 'DELETE', url: '/auth/yahoo/session', headers });
    releaseRefresh();

    assert.equal(signedOut.statusCode, 204);
    assert.equal((await read).statusCode, 401);
    assert.equal(store.sessions.size, 0);
    assert.equal(store.attempts.size, 0);
    assert.equal((await app.inject({ method: 'DELETE', url: '/auth/yahoo/session', headers })).statusCode, 204);
});

test('an invalid refresh grant expires the session while a provider outage allows retry', async (t) => {
    let calls = 0;
    const { app, signIn } = await fixture(t, {
        async exchangeCode() {
            return { accessToken: 'expired-access', refreshToken: 'fixture-refresh', accessExpiresAt: Date.now() - 1 };
        },
        async refresh() {
            if (++calls === 1) throw new Error('Temporary provider outage');
            throw new YahooInvalidGrant();
        }
    });
    const headers = await signIn();

    assert.equal((await app.inject({ url: '/stub/yahoo/leagues', headers })).statusCode, 503);
    assert.equal((await app.inject({ url: '/stub/yahoo/leagues', headers })).statusCode, 401);
    assert.equal((await app.inject({ url: '/stub/yahoo/leagues', headers })).statusCode, 401);
    assert.equal(calls, 2);
});

test('uses Yahoo code exchange and sends the S256 verifier', async (t) => {
    const requests: { url: string; options: RequestInit }[] = [];
    t.mock.method(globalThis, 'fetch', async (url: string, options: RequestInit) => {
        requests.push({ url, options });
        return new Response(JSON.stringify({ access_token: 'access', refresh_token: 'refresh', expires_in: 3600 }));
    });
    const redirectUri = 'https://api.example.test/auth/yahoo/callback';
    const provider = createYahooOAuthProvider({ clientId: 'id', clientSecret: 'secret', redirectUri });
    const authorize = provider.authorizationUrl({ state: 'state', challenge: 's256' });
    assert.equal(authorize.origin + authorize.pathname, 'https://api.login.yahoo.com/oauth2/request_auth');
    assert.equal(authorize.searchParams.get('redirect_uri'), redirectUri);
    assert.equal(authorize.searchParams.get('code_challenge_method'), 'S256');

    const grant = await provider.exchangeCode({ code: 'code', verifier: 'verifier' });
    await provider.refresh('refresh');
    assert.equal(grant.accessToken, 'access');
    assert.equal(grant.refreshToken, 'refresh');
    assert.equal(requests[0]?.url, 'https://api.login.yahoo.com/oauth2/get_token');
    assert.equal(new Headers(requests[0]?.options.headers).get('authorization'), 'Basic aWQ6c2VjcmV0');
    assert.equal((requests[0]?.options.body as URLSearchParams).get('code_verifier'), 'verifier');
    assert.equal((requests[1]?.options.body as URLSearchParams).get('refresh_token'), 'refresh');
});

test('uses the Draft Duck schema for table reads, writes, and callback RPCs', async (t) => {
    const requests: Request[] = [];
    t.mock.method(globalThis, 'fetch', async (input: Parameters<typeof fetch>[0], init: RequestInit) => {
        const request = new Request(input, init);
        requests.push(request);
        const path = new URL(request.url).pathname;

        if (path.endsWith('/claim_yahoo_callback')) {
            return Response.json([{ id: 'fixture-id', pkce_verifier_ciphertext: 'fixture-verifier' }]);
        }
        if (request.method === 'GET') {
            return Response.json([
                { id: 'fixture-id', token_ciphertext: 'fixture-ciphertext', expires_at: '2099-01-01' }
            ]);
        }
        return new Response(null, { status: 204 });
    });
    const store = createYahooTokenStore('https://supabase.example.test', 'fixture-service-key');
    await store.createAttempt({
        id: 'fixture-id',
        claimHash: 'claim-digest',
        stateHash: 'state-digest',
        cookieHash: 'cookie-digest',
        verifierCiphertext: 'fixture-verifier',
        expiresAt: '2099-01-01'
    });

    assert.deepEqual(await store.claimCallback('state-digest', 'cookie-digest'), {
        id: 'fixture-id',
        verifierCiphertext: 'fixture-verifier'
    });
    assert.deepEqual(await store.findSession('bearer-digest'), {
        id: 'fixture-id',
        tokenCiphertext: 'fixture-ciphertext',
        expiresAt: '2099-01-01'
    });
    assert.equal(requests[0]?.headers.get('content-profile'), 'draft_duck');
    assert.equal(requests[1]?.headers.get('content-profile'), 'draft_duck');
    assert.equal(requests[2]?.headers.get('accept-profile'), 'draft_duck');
    assert.equal(requests[2]?.headers.get('authorization'), 'Bearer fixture-service-key');
});

test('rejects oversized ticket exchanges before attempting redemption', async (t) => {
    const { app } = await fixture(t);

    const response = await app.inject({
        method: 'POST',
        url: '/auth/yahoo/session',
        payload: { claim: 'x'.repeat(2048) }
    });

    assert.equal(response.statusCode, 413);
    assert.equal(response.headers['cache-control'], 'no-store');
});
