import { setTimeout as delay } from 'node:timers/promises';

const API_ROOT = 'https://fantasysports.yahooapis.com/fantasy/v2/';
const REQUEST_TIMEOUT_MS = 25_000;
const READ_TIMEOUT_MS = 8_000;
const RETRY_DELAYS_MS = [250, 500];

export class YahooLeagueError extends Error {
    constructor(
        readonly statusCode: 400 | 401 | 403 | 422 | 502 | 503,
        readonly code: string,
        message: string
    ) {
        super(message);
    }
}

export function invalidYahooResponse() {
    return new YahooLeagueError(502, 'YAHOO_UPSTREAM', 'Yahoo returned an unexpected league response.');
}

function unavailableYahoo() {
    return new YahooLeagueError(503, 'YAHOO_UNAVAILABLE', 'Yahoo is temporarily unavailable. Try again shortly.');
}

function retryAfterMs(header: string | null) {
    if (header === null) return 0;
    if (/^\d+$/.test(header)) return Number(header) * 1_000;

    const date = Date.parse(header);
    return Number.isFinite(date) ? Math.max(0, date - Date.now()) : 0;
}

/** Share provider retry and throttle state across the reads for one incoming request. */
export function createYahooRead(accessToken: string, fetcher: typeof fetch) {
    // All constituent reads share a deadline, so paging cannot hold a route open indefinitely.
    const deadline = AbortSignal.timeout(REQUEST_TIMEOUT_MS);
    const expiresAt = performance.now() + REQUEST_TIMEOUT_MS;
    let throttledUntil = 0;

    async function waitToRead(backoff: number | null) {
        if (backoff === null) throw unavailableYahoo();

        const retryAt = performance.now() + backoff;
        // A concurrent read can extend Yahoo's cooldown while this read is waiting.
        while (true) {
            const now = performance.now();
            const readAt = Math.max(retryAt, throttledUntil);
            if (deadline.aborted || Math.max(now, readAt) >= expiresAt) throw unavailableYahoo();
            if (readAt <= now) return;

            try {
                await delay(readAt - now, undefined, { signal: deadline });
            } catch {
                throw unavailableYahoo();
            }
        }
    }

    /** Retry transient reads within the shared deadline and surface revoked access immediately. */
    return async function read(resource: string): Promise<unknown> {
        const url = new URL(resource, API_ROOT);
        url.searchParams.set('format', 'json');

        await waitToRead(0);
        for (const backoff of [...RETRY_DELAYS_MS, null]) {
            const signal = AbortSignal.any([deadline, AbortSignal.timeout(READ_TIMEOUT_MS)]);
            let response: Response;
            try {
                response = await fetcher(url, {
                    headers: { Authorization: `Bearer ${accessToken}`, Accept: 'application/json' },
                    redirect: 'error',
                    signal
                });
            } catch (error) {
                if (!signal.aborted && !(error instanceof TypeError)) throw invalidYahooResponse();
                await waitToRead(backoff);
                continue;
            }

            // Release unread error bodies even when the response won't be retried.
            if (!response.ok) void response.body?.cancel().catch(() => undefined);

            if (response.status === 401) {
                throw new YahooLeagueError(401, 'YAHOO_RECONNECT', 'Reconnect your Yahoo account to continue.');
            }

            if (response.status === 429 || response.status >= 500) {
                const wait = retryAfterMs(response.headers.get('Retry-After'));
                throttledUntil = Math.max(throttledUntil, performance.now() + wait);
                await waitToRead(backoff);
                continue;
            }

            if (!response.ok) throw invalidYahooResponse();

            try {
                return await response.json();
            } catch {
                if (!signal.aborted) throw invalidYahooResponse();
                await waitToRead(backoff);
                continue;
            }
        }

        throw unavailableYahoo();
    };
}
