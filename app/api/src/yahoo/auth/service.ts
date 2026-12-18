import { opaqueToken } from '@draft-duck/core';
import { randomUUID } from 'node:crypto';
import { setTimeout as delay } from 'node:timers/promises';
import { YahooInvalidGrant, type YahooOAuthProvider } from './oauth-provider.ts';
import { type YahooSession, type YahooTokenStore } from './token-store.ts';

import { ATTEMPT_SECONDS, type CallbackResult, type CallbackQuery } from './settings.ts';
import { credentialsSchema, type YahooCredentials, sha256, newToken, seal, unseal } from './credentials.ts';

const REFRESH_WINDOW_MS = 60_000;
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

function bearerDigest(authorization: string | undefined) {
    const parsed = opaqueToken.safeParse(/^Bearer ([^ ]+)$/i.exec(authorization ?? '')?.[1]);
    if (!parsed.success) throw new YahooSessionError(401);
    return sha256(parsed.data);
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
