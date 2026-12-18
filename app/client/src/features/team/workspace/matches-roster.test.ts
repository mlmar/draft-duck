import type { YahooLeague, YahooTeamLabSnapshot } from '@draft-duck/core';
import { expect, it } from 'vitest';
import { matchesRoster } from './matches-roster';

it('accepts a reordered roster but rejects stale positions, players, seasons and managers', () => {
    const players = ['a', 'b'].map((playerKey) => ({
        playerKey,
        name: playerKey,
        position: 'G',
        eligiblePositions: ['G'],
        canDrop: true
    }));
    const details: YahooLeague = {
        leagueKey: 'league',
        name: 'League',
        userTeamKey: 'me',
        season: '2026',
        teams: [{ teamKey: 'me', name: 'Me', players }],
        categories: [],
        rosterPositions: []
    };
    const snapshot: YahooTeamLabSnapshot = {
        userTeamKey: 'me',
        season: '2026',
        source: 'season',
        categories: [],
        actual: { coverage: 'unavailable', teams: [], ranks: [], strengths: {} },
        roster: players
            .map((player) => ({ ...player, included: true, sample: { status: 'missing' as const } }))
            .reverse()
    };

    expect(matchesRoster(details, snapshot)).toBe(true);

    expect(matchesRoster(details, { ...snapshot, season: '2025' })).toBe(false);
    expect(matchesRoster(details, { ...snapshot, userTeamKey: 'other' })).toBe(false);
    expect(matchesRoster(details, { ...snapshot, roster: [] })).toBe(false);
    for (const change of [{ position: 'IL' }, { playerKey: 'new' }]) {
        const roster = snapshot.roster.map((player) => ({ ...player, ...change }));
        expect(matchesRoster(details, { ...snapshot, roster })).toBe(false);
    }
});
