import { expect, it } from 'vitest';
import { rankResponseSchema, sessionResponse } from './http.ts';

it('rejects malformed ranking envelopes and incomplete player rows', () => {
    expect(rankResponseSchema.safeParse({ players: [] }).success).toBe(true);
    expect(
        rankResponseSchema.safeParse({ players: [{ playerId: 'a', name: 'A', rank: 1, composite: 1, z: {} }] }).success
    ).toBe(false);
    expect(rankResponseSchema.safeParse({}).success).toBe(false);
});

it('accepts the tab handoff format with a parseable expiry', () => {
    const session = { bearer: 'A'.repeat(43), expiresAt: '2026-12-03T12:00:00.000Z' };
    expect(sessionResponse.parse(session)).toEqual(session);
    expect(sessionResponse.safeParse({ ...session, expiresAt: 'never' }).success).toBe(false);
});
