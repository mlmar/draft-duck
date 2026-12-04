import type { DraftProfile, YahooCategory, YahooRosterBuild, YahooValues } from '@draft-duck/core';
import { describe, expect, it } from 'vitest';
import { strengthLabel, summarizeRosterFit } from './roster-insights';

const categories: YahooCategory[] = [
    { id: 'pts', label: 'PTS', key: 'pts', direction: 'higher' },
    { id: 'ast', label: 'AST', key: 'ast', direction: 'higher' },
    { id: 'fg', label: 'FG%', key: 'fgPct', direction: 'higher' },
    { id: 'ft', label: 'FT%', key: 'ftPct', direction: 'higher' },
    { id: 'blk', label: 'BLK', key: 'blk', direction: 'higher' },
    { id: 'reb', label: 'REB', key: 'trb', direction: 'higher' }
];

const profile: DraftProfile = {
    leagueSize: 12,
    draftRounds: 13,
    draftType: 'snake',
    enabledCats: ['pts', 'ast', 'fgPct', 'ftPct', 'blk'],
    stances: { ast: 'custom', fgPct: 'punt', ftPct: 'custom' },
    // Retain a stale punt intensity to verify that the explicit stance takes precedence.
    intensity: { ast: 2, fgPct: 1, ftPct: 0 }
};

function rosterBuild(strengths: YahooValues, coverage: YahooRosterBuild['coverage'] = 'complete'): YahooRosterBuild {
    return {
        strengths,
        coverage,
        teams: [],
        ranks: Object.entries(strengths).flatMap(([categoryId, percentile]) => {
            if (percentile === null) return [];

            const rank = Math.round((1 - percentile / 100) * 3) + 1;
            return [
                { categoryId, teamKey: 'me', rank },
                ...['first', 'second', 'third'].map((teamKey, index) => ({ categoryId, teamKey, rank: index + 1 }))
            ];
        })
    };
}

describe('roster fit summary', () => {
    it('chooses by weight for gaps and excludes punts, custom zero, and disabled categories', () => {
        const actual = rosterBuild({ pts: 0, ast: 100 / 3, fg: 100, ft: 100, blk: 200 / 3, reb: 100 });

        const summary = summarizeRosterFit(categories, profile, 'me', actual);

        expect(summary.gap).toMatchObject({ label: 'AST', weight: 2, comparableTeams: 4 });
        expect(summary.strongest).toMatchObject({ label: 'BLK', rank: 2, comparableTeams: 4 });
        expect(summary.complete).toBe(true);
    });

    it('keeps Yahoo category order for tied measurements', () => {
        const actual = rosterBuild({ pts: 0, ast: 200 / 3, blk: 0 });
        const neutral = { ...profile, stances: {}, intensity: {} };

        expect(summarizeRosterFit(categories, neutral, 'me', actual).gap?.label).toBe('PTS');
    });

    it('distinguishes middle ranks, incomplete ranks, and a build with no weighted overlap', () => {
        const full = summarizeRosterFit(categories, profile, 'me', rosterBuild({ pts: 50, ast: 50, blk: 50 }));
        const partial = summarizeRosterFit(categories, profile, 'me', rosterBuild({ pts: 50, ast: null }, 'partial'));
        const noOverlap = summarizeRosterFit(categories, { ...profile, enabledCats: ['ftPct'] }, 'me');

        expect(strengthLabel(50)).toBe('Middle');
        expect(full).toMatchObject({ gap: undefined, complete: true, hasMeasurements: true });
        expect(partial).toMatchObject({ gap: undefined, complete: false, hasMeasurements: true });
        expect(noOverlap).toMatchObject({ hasWeightedCategories: false, hasMeasurements: false });
    });
});
