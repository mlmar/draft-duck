import { rankResponseSchema } from '@draft-duck/core';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildApp } from './app.ts';

test('/rank accepts legacy and sparse profiles and reports invalid fields in its existing envelope', async (t) => {
    const app = await buildApp({ clientOrigin: 'https://draft-duck.example.test' });
    t.after(() => app.close());

    const profile = { leagueSize: 12, draftRounds: 13, draftType: 'snake', enabledCats: ['pts'] };
    const rank = (profile: object) => app.inject({ method: 'POST', url: '/rank', payload: { profile } });

    const legacy = await rank(profile);
    const sparse = await rank({ ...profile, stances: { pts: 'need' }, intensity: { pts: 2 } });
    assert.equal(legacy.statusCode, 200);
    assert.ok(legacy.json().players.length > 0);
    assert.equal(sparse.statusCode, 200);
    assert.ok(sparse.json().players.length > 0);

    assert.deepEqual(rankResponseSchema.parse(legacy.json()), legacy.json());
    assert.deepEqual(rankResponseSchema.parse(sparse.json()), sparse.json());

    const invalid = await rank({ ...profile, stances: { unknown: 'punt' }, intensity: { pts: 4 } });
    const body = invalid.json();
    assert.equal(invalid.statusCode, 400);
    assert.equal(body.error, 'Invalid rank request');
    assert.deepEqual(
        body.issues.map(({ path }: { path: string[] }) => path),
        [
            ['profile', 'stances', 'unknown'],
            ['profile', 'intensity', 'pts']
        ]
    );
});
