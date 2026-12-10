import type {
    DraftProfile,
    RankedPlayer,
    YahooLabPlayerSample,
    YahooLabSearchPlayer,
    YahooLeague,
    YahooLeagueOption,
    YahooMatchup,
    YahooRecommendations,
    YahooSeason,
    YahooTeamLabSnapshot
} from '@draft-duck/core';

const configuredApiUrl = import.meta.env.PUBLIC_API_URL;
const API_URL = configuredApiUrl ?? 'http://localhost:3300';
const WARM_UP_COOLDOWN_MS = 60_000;
const WARM_UP_TIMEOUT_MS = 15_000;
let lastWarmUpAt: number | undefined;

export function warmApi(): void {
    // Require browser input so passive crawls and prerendering do not wake Cloud Run.
    if (
        !import.meta.env.PROD ||
        !configuredApiUrl ||
        typeof window === 'undefined' ||
        !navigator.userActivation?.hasBeenActive
    ) {
        return;
    }

    const now = performance.now();
    if (lastWarmUpAt !== undefined && now - lastWarmUpAt < WARM_UP_COOLDOWN_MS) return;
    lastWarmUpAt = now;

    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), WARM_UP_TIMEOUT_MS);

    void fetch(`${configuredApiUrl}/health`, {
        method: 'GET',
        credentials: 'omit',
        cache: 'no-store',
        signal: controller.signal
    })
        .catch(() => {
            // The user's own API request handles failures independently.
        })
        .finally(() => window.clearTimeout(timeout));
}

// Thin POST /rank. The draft query owns loading and error UI.
export async function rankPlayers(profile: DraftProfile): Promise<RankedPlayer[]> {
    const response = await fetch(`${API_URL}/rank`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ profile })
    });
    if (!response.ok) {
        throw new Error('Could not rank the board. Try again in a moment.');
    }
    const data: { players: RankedPlayer[] } = await response.json();
    return data.players;
}

export class YahooApiError extends Error {
    constructor(
        readonly status: number,
        readonly code?: string
    ) {
        super('Yahoo request failed');
    }
}

export function yahooStartUrl(claimHash: string) {
    const query = new URLSearchParams({ claim: claimHash });
    return `${API_URL}/auth/yahoo/start?${query}`;
}

export async function exchangeYahooTicket(
    ticket: string,
    claim: string
): Promise<{ bearer: string; expiresAt: string }> {
    const response = await fetch(`${API_URL}/auth/yahoo/session`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ticket, claim })
    });
    if (!response.ok) throw new YahooApiError(response.status);
    return response.json();
}

export async function loadYahooLeagues(bearer: string, signal: AbortSignal): Promise<YahooLeagueOption[]> {
    const data = await requestYahoo<{ leagues: YahooLeagueOption[] }>('/yahoo/leagues', bearer, signal);
    return data.leagues;
}

export function loadYahooLeague(bearer: string, leagueKey: string, signal: AbortSignal) {
    return requestYahoo<YahooLeague>(leaguePath(leagueKey), bearer, signal);
}

export function loadYahooSeason(bearer: string, leagueKey: string, signal: AbortSignal) {
    return requestYahoo<YahooSeason>(`${leaguePath(leagueKey)}/season`, bearer, signal);
}

export function loadYahooTeamLab(bearer: string, leagueKey: string, signal: AbortSignal) {
    return requestYahoo<YahooTeamLabSnapshot>(`${leaguePath(leagueKey)}/team-lab`, bearer, signal);
}

export function searchYahooPlayers(bearer: string, leagueKey: string, name: string, signal: AbortSignal) {
    return requestYahoo<{ players: YahooLabSearchPlayer[] }>(`${leaguePath(leagueKey)}/player-search`, bearer, signal, {
        method: 'POST',
        body: JSON.stringify({ name })
    });
}

export function loadYahooLabPlayerStats(
    bearer: string,
    leagueKey: string,
    playerKey: string,
    { season, source }: Pick<YahooTeamLabSnapshot, 'season' | 'source'>,
    signal: AbortSignal
) {
    return requestYahoo<YahooLabPlayerSample>(`${leaguePath(leagueKey)}/player-stats`, bearer, signal, {
        method: 'POST',
        body: JSON.stringify({ playerKey, season, source })
    });
}

export function loadYahooMatchup(bearer: string, leagueKey: string, signal: AbortSignal) {
    return requestYahoo<YahooMatchup>(`${leaguePath(leagueKey)}/matchup`, bearer, signal);
}

export function loadYahooRecommendations(
    bearer: string,
    leagueKey: string,
    view: 'season' | 'matchup',
    profile: DraftProfile,
    signal: AbortSignal
) {
    return requestYahoo<YahooRecommendations>(`${leaguePath(leagueKey)}/recommendations`, bearer, signal, {
        method: 'POST',
        body: JSON.stringify({ view, profile })
    });
}

function leaguePath(leagueKey: string) {
    return `/yahoo/leagues/${encodeURIComponent(leagueKey)}`;
}

// Abort private reads when their view closes and keep them out of the browser's HTTP cache.
async function requestYahoo<T>(
    path: string,
    bearer: string,
    signal: AbortSignal,
    request?: { method: 'POST'; body: string }
): Promise<T> {
    const headers = new Headers({ Authorization: `Bearer ${bearer}` });
    if (request) headers.set('Content-Type', 'application/json');

    const response = await fetch(`${API_URL}${path}`, { ...request, headers, signal, cache: 'no-store' });
    if (!response.ok) {
        // The league API distinguishes failures with the same HTTP status. Other responses may have no JSON body.
        const body: unknown = await response.json().catch(() => null);
        const code =
            body && typeof body === 'object' && 'code' in body && typeof body.code === 'string' ? body.code : undefined;
        throw new YahooApiError(response.status, code);
    }

    return response.json();
}

export async function deleteYahooSession(bearer: string): Promise<void> {
    const response = await fetch(`${API_URL}/auth/yahoo/session`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${bearer}` }
    });
    if (!response.ok) throw new YahooApiError(response.status);
}
