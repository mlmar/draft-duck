import { createCipheriv, createDecipheriv, createHash, randomBytes, randomUUID } from 'node:crypto';
import { setTimeout as delay } from 'node:timers/promises';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { createYahooOAuthProvider, YahooInvalidGrant, type YahooOAuthProvider } from './oauth-provider.ts';
import { createYahooTokenStore, type YahooSession, type YahooTokenStore } from './token-store.ts';

const AUTH_PATH = '/auth/yahoo';
const CALLBACK_PATH = `${AUTH_PATH}/callback`;
const ATTEMPT_SECONDS = 600;
const REFRESH_WINDOW_MS = 60_000;
const opaqueToken = z.string().regex(/^[A-Za-z0-9_-]{43}$/);
const startQuery = z.object({ claim: opaqueToken });
const callbackQuery = z.object({
    state: opaqueToken,
    code: z.string().min(1).max(2_048).optional(),
    error: z.string().min(1).max(128).optional()
});
const sessionRequest = z.object({ ticket: opaqueToken, claim: opaqueToken });
const credentialsSchema = z.object({
    accessToken: z.string().min(1),
    refreshToken: z.string().min(1),
    accessExpiresAt: z.number().int().positive()
});

type YahooCredentials = z.infer<typeof credentialsSchema>;
type CallbackResult = { yahooTicket: string } | { yahooError: 'denied' | 'expired' | 'unavailable' };
type CallbackQuery = z.infer<typeof callbackQuery>;
type YahooAuthService = ReturnType<typeof createYahooAuthService>;

export type YahooAuthOptions = {
    service?: YahooAuthService;
    teamUrl?: URL;
    secureCookies?: boolean;
};

export class YahooSessionError extends Error {
    constructor(readonly statusCode: 401 | 503) {
        super(statusCode === 401 ? 'Yahoo session expired' : 'Yahoo connection unavailable');
    }
}

const sha256 = (value: string) => createHash('sha256').update(value).digest('base64url');
const newToken = () => randomBytes(32).toString('base64url');

function bearerDigest(authorization: string | undefined) {
    const parsed = opaqueToken.safeParse(/^Bearer ([^ ]+)$/i.exec(authorization ?? '')?.[1]);
    if (!parsed.success) throw new YahooSessionError(401);
    return sha256(parsed.data);
}

function seal(key: Buffer, context: string, value: string) {
    const nonce = randomBytes(12);
    const cipher = createCipheriv('aes-256-gcm', key, nonce);
    cipher.setAAD(Buffer.from(context));

    const ciphertext = Buffer.concat([cipher.update(value, 'utf8'), cipher.final()]);
    return [
        'v1',
        nonce.toString('base64url'),
        cipher.getAuthTag().toString('base64url'),
        ciphertext.toString('base64url')
    ].join('.');
}

function unseal(key: Buffer, context: string, envelope: string) {
    const [version, nonce, tag, ciphertext, ...extra] = envelope.split('.');
    if (version !== 'v1' || !nonce || !tag || !ciphertext || extra.length) {
        throw new Error('Invalid Yahoo credential envelope');
    }

    const decipher = createDecipheriv('aes-256-gcm', key, Buffer.from(nonce, 'base64url'), { authTagLength: 16 });
    decipher.setAAD(Buffer.from(context));
    decipher.setAuthTag(Buffer.from(tag, 'base64url'));
    return Buffer.concat([decipher.update(Buffer.from(ciphertext, 'base64url')), decipher.final()]).toString('utf8');
}

export function createYahooAuthService({
    store,
    provider,
    encryptionKey
}: {
    store: YahooTokenStore;
    provider: YahooOAuthProvider;
    encryptionKey: Buffer;
}) {
    function sealCredentials(id: string, credentials: YahooCredentials) {
        return seal(encryptionKey, `yahoo:tokens:${id}`, JSON.stringify(credentials));
    }

    async function refreshSession(
        bearerHash: string,
        session: YahooSession,
        leaseId: string,
        credentials: YahooCredentials
    ) {
        let grant;
        try {
            grant = await provider.refresh(credentials.refreshToken);
        } catch (error) {
            const invalidGrant = error instanceof YahooInvalidGrant;
            const updated = await store.finishRefresh(bearerHash, leaseId, { expire: invalidGrant });
            if (updated) throw new YahooSessionError(invalidGrant ? 401 : 503);
            return;
        }

        const updated = await store.finishRefresh(bearerHash, leaseId, {
            tokenCiphertext: sealCredentials(session.id, {
                accessToken: grant.accessToken,
                refreshToken: grant.refreshToken ?? credentials.refreshToken,
                accessExpiresAt: grant.accessExpiresAt
            })
        });
        if (updated) return grant.accessToken;
    }

    return {
        async start(claimHash: string) {
            await store.pruneExpired();

            const id = randomUUID();
            const state = newToken();
            const verifier = newToken();
            const cookieSecret = newToken();
            await store.createAttempt({
                id,
                claimHash,
                stateHash: sha256(state),
                cookieHash: sha256(cookieSecret),
                verifierCiphertext: seal(encryptionKey, `yahoo:pkce:${id}`, verifier),
                expiresAt: new Date(Date.now() + ATTEMPT_SECONDS * 1_000).toISOString()
            });

            return { state, cookieSecret, url: provider.authorizationUrl({ state, challenge: sha256(verifier) }) };
        },
        async callback(query: CallbackQuery, cookieSecret: string): Promise<CallbackResult> {
            const attempt = await store.claimCallback(sha256(query.state), sha256(cookieSecret));
            if (!attempt) return { yahooError: 'expired' };

            if (!query.code || query.error) {
                await store.finishCallback(attempt.id);
                return { yahooError: query.error === 'access_denied' ? 'denied' : 'unavailable' };
            }

            let credentials: YahooCredentials;
            try {
                const verifier = unseal(encryptionKey, `yahoo:pkce:${attempt.id}`, attempt.verifierCiphertext);
                credentials = credentialsSchema.parse(await provider.exchangeCode({ code: query.code, verifier }));
            } catch (error) {
                await store.finishCallback(attempt.id);
                return { yahooError: error instanceof YahooInvalidGrant ? 'expired' : 'unavailable' };
            }

            const ticket = newToken();
            const completed = await store.finishCallback(attempt.id, {
                ticketHash: sha256(ticket),
                tokenCiphertext: sealCredentials(attempt.id, credentials)
            });
            return completed ? { yahooTicket: ticket } : { yahooError: 'expired' };
        },
        async redeem(ticket: string, claim: string) {
            const bearer = newToken();
            const expiresAt = await store.redeemTicket(sha256(ticket), sha256(claim), sha256(bearer));
            if (!expiresAt) throw new YahooSessionError(401);
            return { bearer, expiresAt };
        },
        async getYahooAccessToken(authorization: string | undefined) {
            const bearerHash = bearerDigest(authorization);

            // A competing instance can use the committed replacement without refreshing again.
            for (const wait of [0, 80, 160, 320, 640]) {
                if (wait) await delay(wait);

                const session = await store.findSession(bearerHash);
                if (!session) throw new YahooSessionError(401);

                const credentials = credentialsSchema.parse(
                    JSON.parse(unseal(encryptionKey, `yahoo:tokens:${session.id}`, session.tokenCiphertext))
                );
                if (credentials.accessExpiresAt > Date.now() + REFRESH_WINDOW_MS) return credentials.accessToken;

                const leaseId = randomUUID();
                if (await store.acquireRefresh(bearerHash, session.tokenCiphertext, leaseId)) {
                    const accessToken = await refreshSession(bearerHash, session, leaseId, credentials);
                    if (accessToken) return accessToken;
                }
            }

            throw new YahooSessionError(503);
        },
        async signOut(authorization: string | undefined) {
            await store.signOut(bearerDigest(authorization));
        }
    };
}

function callbackCookieName(state: string, secure: boolean) {
    const prefix = secure ? '__Secure-' : '';
    return `${prefix}dd_yahoo_${sha256(state).slice(0, 24)}`;
}

function callbackCookie(name: string, value: string, maxAge: number, secure: boolean) {
    return `${name}=${value}; Max-Age=${maxAge}; Path=${CALLBACK_PATH}; HttpOnly; SameSite=Lax${secure ? '; Secure' : ''}`;
}

function readCookie(header: string | undefined, name: string) {
    const prefix = `${name}=`;
    return header
        ?.split(';')
        .map((part) => part.trim())
        .find((part) => part.startsWith(prefix))
        ?.slice(prefix.length);
}

function teamReturn(teamUrl: URL, result: CallbackResult) {
    const target = new URL(teamUrl);
    target.hash = new URLSearchParams(result).toString();
    return target.href;
}

export async function registerYahooAuthRoutes(app: FastifyInstance, options: YahooAuthOptions) {
    const { service, teamUrl, secureCookies = false } = options;

    await app.register(async (auth) => {
        auth.addHook('onRequest', async (_request, reply) => {
            reply.header('Cache-Control', 'no-store').header('Referrer-Policy', 'no-referrer');
        });

        auth.setErrorHandler((error, _request, reply) => {
            if (error instanceof YahooSessionError) {
                return reply.code(error.statusCode).send({ error: error.message });
            }
            if (error instanceof Error && 'statusCode' in error && error.statusCode === 400) {
                return reply.code(400).send({ error: 'Invalid Yahoo request' });
            }
            return reply.code(503).send({ error: 'Yahoo connection unavailable' });
        });

        auth.get(`${AUTH_PATH}/start`, async (request, reply) => {
            if (!teamUrl) throw new YahooSessionError(503);
            if (!service) return reply.redirect(teamReturn(teamUrl, { yahooError: 'unavailable' }));

            const query = startQuery.safeParse(request.query);
            if (!query.success) return reply.redirect(teamReturn(teamUrl, { yahooError: 'expired' }));

            try {
                const { state, cookieSecret, url } = await service.start(query.data.claim);
                const cookieName = callbackCookieName(state, secureCookies);
                reply.header('Set-Cookie', callbackCookie(cookieName, cookieSecret, ATTEMPT_SECONDS, secureCookies));
                return reply.redirect(url.href);
            } catch {
                return reply.redirect(teamReturn(teamUrl, { yahooError: 'unavailable' }));
            }
        });

        auth.get(CALLBACK_PATH, async (request, reply) => {
            if (!teamUrl) throw new YahooSessionError(503);
            if (!service) return reply.redirect(teamReturn(teamUrl, { yahooError: 'unavailable' }));

            const query = callbackQuery.safeParse(request.query);
            if (!query.success) return reply.redirect(teamReturn(teamUrl, { yahooError: 'expired' }));

            const cookieName = callbackCookieName(query.data.state, secureCookies);
            const cookieSecret = opaqueToken.safeParse(readCookie(request.headers.cookie, cookieName));
            reply.header('Set-Cookie', callbackCookie(cookieName, '', 0, secureCookies));
            if (!cookieSecret.success) return reply.redirect(teamReturn(teamUrl, { yahooError: 'expired' }));

            try {
                const result = await service.callback(query.data, cookieSecret.data);
                return reply.redirect(teamReturn(teamUrl, result));
            } catch {
                return reply.redirect(teamReturn(teamUrl, { yahooError: 'unavailable' }));
            }
        });

        auth.post(`${AUTH_PATH}/session`, async (request, reply) => {
            if (!service) throw new YahooSessionError(503);

            const body = sessionRequest.safeParse(request.body);
            if (!body.success) return reply.code(400).send({ error: 'Invalid Yahoo session request' });

            return service.redeem(body.data.ticket, body.data.claim);
        });

        auth.delete(`${AUTH_PATH}/session`, async (request, reply) => {
            if (!service) throw new YahooSessionError(503);

            await service.signOut(request.headers.authorization);
            return reply.code(204).send();
        });
    });
}

function configuredUrl(value: string | undefined) {
    if (!value || !URL.canParse(value)) return;

    const url = new URL(value);
    if (url.username || url.password || url.search || url.hash) return;

    const loopback = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
    if (url.protocol === 'https:' || (url.protocol === 'http:' && loopback)) return url;
}

export function yahooAuthFromEnv(env: NodeJS.ProcessEnv, clientOrigin: string): YahooAuthOptions {
    const appUrl = configuredUrl(env.CLIENT_APP_URL);
    if (!appUrl || appUrl.origin !== clientOrigin) return {};
    if (!appUrl.pathname.endsWith('/')) appUrl.pathname += '/';

    const teamUrl = new URL('team', appUrl);
    const redirectUri = configuredUrl(env.YAHOO_REDIRECT_URI);
    const supabaseUrl = configuredUrl(env.SUPABASE_URL);
    const { YAHOO_CLIENT_ID: clientId, YAHOO_CLIENT_SECRET: clientSecret, SUPABASE_KEY: supabaseKey } = env;
    const encodedKey = env.AUTH_TOKEN_ENCRYPTION_KEY ?? '';
    const encryptionKey = Buffer.from(encodedKey, 'base64');

    if (
        redirectUri?.pathname !== CALLBACK_PATH ||
        !clientId?.trim() ||
        !clientSecret?.trim() ||
        !supabaseUrl ||
        !supabaseKey?.trim() ||
        encryptionKey.length !== 32 ||
        encryptionKey.toString('base64') !== encodedKey
    ) {
        return { teamUrl };
    }

    const service = createYahooAuthService({
        store: createYahooTokenStore(supabaseUrl.href, supabaseKey),
        provider: createYahooOAuthProvider({ clientId, clientSecret, redirectUri: redirectUri.href }),
        encryptionKey
    });
    return { service, teamUrl, secureCookies: redirectUri.protocol === 'https:' };
}
