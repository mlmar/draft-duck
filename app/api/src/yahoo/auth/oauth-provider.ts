import { z } from 'zod';

export type YahooTokenGrant = {
    accessToken: string;
    refreshToken?: string;
    accessExpiresAt: number;
};

export interface YahooOAuthProvider {
    authorizationUrl(input: { state: string; challenge: string }): URL;
    exchangeCode(input: { code: string; verifier: string }): Promise<YahooTokenGrant>;
    refresh(refreshToken: string): Promise<YahooTokenGrant>;
}

export class YahooInvalidGrant extends Error {}

const tokenSchema = z.object({
    access_token: z.string().min(1),
    refresh_token: z.string().min(1).optional(),
    expires_in: z.number().int().positive().max(31_536_000)
});

export function createYahooOAuthProvider({
    clientId,
    clientSecret,
    redirectUri
}: {
    clientId: string;
    clientSecret: string;
    redirectUri: string;
}): YahooOAuthProvider {
    const authorization = `Basic ${Buffer.from(`${clientId}:${clientSecret}`).toString('base64')}`;

    async function requestToken(params: Record<string, string>): Promise<YahooTokenGrant> {
        const requestedAt = Date.now();
        const response = await fetch('https://api.login.yahoo.com/oauth2/get_token', {
            method: 'POST',
            headers: { Authorization: authorization, 'Content-Type': 'application/x-www-form-urlencoded' },
            body: new URLSearchParams({ redirect_uri: redirectUri, ...params }),
            redirect: 'error',
            signal: AbortSignal.timeout(8_000)
        });
        const body: unknown = await response.json();

        if (!response.ok) {
            if (z.object({ error: z.literal('invalid_grant') }).safeParse(body).success) {
                throw new YahooInvalidGrant();
            }
            throw new Error('Yahoo token request failed');
        }

        const parsed = tokenSchema.safeParse(body);
        if (!parsed.success) throw new Error('Yahoo returned invalid credentials');

        return {
            accessToken: parsed.data.access_token,
            refreshToken: parsed.data.refresh_token,
            accessExpiresAt: requestedAt + parsed.data.expires_in * 1_000
        };
    }

    return {
        authorizationUrl({ state, challenge }) {
            const url = new URL('https://api.login.yahoo.com/oauth2/request_auth');
            // Yahoo applies the private Fantasy Sports Read permission registered for this app.
            url.search = new URLSearchParams({
                client_id: clientId,
                redirect_uri: redirectUri,
                response_type: 'code',
                state,
                code_challenge: challenge,
                code_challenge_method: 'S256'
            }).toString();
            return url;
        },
        exchangeCode({ code, verifier }) {
            return requestToken({ grant_type: 'authorization_code', code, code_verifier: verifier });
        },
        refresh(refreshToken) {
            return requestToken({ grant_type: 'refresh_token', refresh_token: refreshToken });
        }
    };
}
