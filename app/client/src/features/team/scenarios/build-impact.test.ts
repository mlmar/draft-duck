import type { DraftProfile, YahooCategory, YahooValues } from '@draft-duck/core';
import { describe, expect, it } from 'vitest';
import { measureBuildImpact } from './build-impact';

const categories: YahooCategory[] = [
    { id: 'pts', label: 'PTS', key: 'pts', direction: 'higher' },
    { id: 'fg', label: 'FG%', key: 'fgPct', direction: 'higher' },
    { id: 'to', label: 'TO', key: 'tov', direction: 'lower' },
    { id: 'ast', label: 'AST', key: 'ast', direction: 'higher' },
    { id: 'reb', label: 'REB', key: 'trb', direction: 'higher' }
];

const profile: DraftProfile = {
    leagueSize: 12,
    draftRounds: 13,
    draftType: 'snake',
    enabledCats: ['pts', 'fgPct', 'tov', 'ast'],
    stances: { pts: 'need', ast: 'punt' },
    // Legacy profiles can retain a positive intensity for a category marked Punt.
    intensity: { ast: 1 }
};

function build(values: YahooValues) {
    return {
        strengths: { pts: 50, fg: 50, to: 50, ast: 50, reb: 50 },
        ranks: categories.map(({ id }) => ({ categoryId: id, teamKey: 'me', rank: 5 })),
        coverage: 'partial' as const,
        teams: [
            { teamKey: 'other', name: 'Other team', values: { pts: 1 }, partial: false },
            { teamKey: 'me', name: 'My team', values, partial: false }
        ]
    };
}

describe('Team Lab build impact', () => {
    it('shows production changes without rank movement and summarizes weighted categories', () => {
        const actual = build({ pts: 12.5, fg: 0.502, to: 2.2, ast: 6, reb: 3 });
        const scenario = build({ pts: 12.6, fg: 0.497, to: 2, ast: 0, reb: 2 });
        const impact = measureBuildImpact(categories, profile, 'me', actual, scenario);

        expect(impact.changes.get('pts')).toEqual({ delta: '+0.1', direction: 'improved' });
        expect(impact.changes.get('fg')).toEqual({ delta: expect.stringMatching(/0\.5 pp$/), direction: 'declined' });
        expect(impact.changes.get('to')).toEqual({ delta: expect.stringMatching(/0\.2$/), direction: 'improved' });
        expect(impact.changes.has('ast')).toBe(true);
        expect(impact.changes.has('reb')).toBe(true);
        expect(impact.weighted).toEqual({ improved: 2, declined: 1, unavailable: 0 });
    });

    it('separates missing values from ties and changes below the display precision', () => {
        const actual = build({ pts: 12, fg: 0.502, to: 2 });
        const scenario = build({ pts: 12.02, fg: null, to: 2 });
        const impact = measureBuildImpact(categories, profile, 'me', actual, scenario);

        expect(impact.changes.size).toBe(0);
        expect(impact.weighted).toEqual({ improved: 0, declined: 0, unavailable: 1 });
    });
});
