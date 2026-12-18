import { createYahooOAuthProvider } from './oauth-provider.ts';
import { createYahooTokenStore } from './token-store.ts';

import { CALLBACK_PATH } from './settings.ts';
import { type YahooAuthOptions, createYahooAuthService } from './service.ts';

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
