import { sessionResponse } from '@draft-duck/core';

import { API_URL } from '@/shared/http/api';
import { YahooApiError } from './yahoo';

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
    const parsed = sessionResponse.safeParse(await response.json().catch(() => null));
    if (!parsed.success) throw new YahooApiError(502);
    return parsed.data;
}

export async function deleteYahooSession(bearer: string): Promise<void> {
    const response = await fetch(`${API_URL}/auth/yahoo/session`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${bearer}` }
    });
    if (!response.ok) throw new YahooApiError(response.status);
}
