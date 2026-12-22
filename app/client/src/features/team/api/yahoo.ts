import { seriesResponse, yahooResponses, yahooFailure } from '@draft-duck/core';
import type { DraftProfile, YahooLeagueOption, YahooTeamLabSnapshot } from '@draft-duck/core';

import { API_URL } from '@/shared/http/api';

export class YahooApiError extends Error {
    constructor(
        readonly status: number,
        readonly code?: string
    ) {
        super('Yahoo request failed');
    }
}

export async function loadYahooLeagues(bearer: string, signal: AbortSignal): Promise<YahooLeagueOption[]> {
    const data = await requestYahoo(yahooResponses.leagues, '/yahoo/leagues', bearer, signal);
    return data.leagues;
}

export function loadYahooLeague(bearer: string, leagueKey: string, signal: AbortSignal) {
    return requestYahoo(yahooResponses.details, leaguePath(leagueKey), bearer, signal);
}

function weekQuery(week?: number) {
    return week ? `?week=${week}` : '';
}

export function loadSeries(bearer: string, leagueKey: string, signal: AbortSignal, week?: number) {
    return requestYahoo(seriesResponse, `${leaguePath(leagueKey)}/series${weekQuery(week)}`, bearer, signal);
}

export function loadYahooSeason(bearer: string, leagueKey: string, signal: AbortSignal, week?: number) {
    return requestYahoo(yahooResponses.season, `${leaguePath(leagueKey)}/season${weekQuery(week)}`, bearer, signal);
}

export function loadYahooTeamLab(bearer: string, leagueKey: string, signal: AbortSignal) {
    return requestYahoo(yahooResponses.snapshot, `${leaguePath(leagueKey)}/team-lab`, bearer, signal);
}

export function searchYahooPlayers(bearer: string, leagueKey: string, name: string, signal: AbortSignal) {
    return requestYahoo(yahooResponses.search, `${leaguePath(leagueKey)}/player-search`, bearer, signal, {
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
    return requestYahoo(yahooResponses.stats, `${leaguePath(leagueKey)}/player-stats`, bearer, signal, {
        method: 'POST',
        body: JSON.stringify({ playerKey, season, source })
    });
}

export function loadYahooMatchup(bearer: string, leagueKey: string, signal: AbortSignal, week?: number) {
    return requestYahoo(yahooResponses.matchup, `${leaguePath(leagueKey)}/matchup${weekQuery(week)}`, bearer, signal);
}

export function loadYahooRecommendations(
    bearer: string,
    leagueKey: string,
    view: 'season' | 'matchup',
    profile: DraftProfile,
    signal: AbortSignal
) {
    return requestYahoo(yahooResponses.advice, `${leaguePath(leagueKey)}/recommendations`, bearer, signal, {
        method: 'POST',
        body: JSON.stringify({ view, profile })
    });
}

function leaguePath(leagueKey: string) {
    return `/yahoo/leagues/${encodeURIComponent(leagueKey)}`;
}

// Abort private reads when their view closes and keep them out of the browser's HTTP cache.
async function requestYahoo<T>(
    schema: { safeParse(input: unknown): { success: true; data: T } | { success: false } },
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
        const failure = yahooFailure.safeParse(body);
        throw new YahooApiError(response.status, failure.data?.code);
    }

    const parsed = schema.safeParse(await response.json().catch(() => null));
    if (!parsed.success) throw new YahooApiError(502);
    return parsed.data;
}
