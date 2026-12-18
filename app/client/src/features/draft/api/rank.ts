import { rankResponseSchema } from '@draft-duck/core';
import type { DraftProfile, RankedPlayer } from '@draft-duck/core';

import { API_URL } from '@/shared/http/api';

// Thin POST /rank. The draft query owns loading and error UI.
export async function rankPlayers(profile: DraftProfile): Promise<RankedPlayer[]> {
    const response = await fetch(`${API_URL}/rank`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ profile })
    });
    const data = response.ok ? rankResponseSchema.safeParse(await response.json().catch(() => null)) : null;
    if (!data?.success) throw new Error('Could not rank the board. Try again in a moment.');
    return data.data.players;
}
