import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { RosterStrategyComparison } from './roster-strategy';
import { scoreYahooRosterFit } from '@draft-duck/core';
import type { DraftProfile, YahooCategory, YahooRosterBuild, YahooValues } from '@draft-duck/core';
import { describe, expect, it } from 'vitest';
import {
    closestRosterPresets,
    comparableRosterFits,
    rosterPresetProfile,
    rosterPresetRationale,
    rosterStrategyRows,
    strengthLabel,
    summarizeRosterFit
} from './roster-insights';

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

describe('category strategy', () => {
    it('keeps preferred and closest strategies separate on the same roster evidence', () => {
        const eligible = categories.filter(({ key }) => key === 'ast' || key === 'trb');
        const actual = rosterBuild({ ast: 75, reb: 50 });
        const base = { ...profile, enabledCats: ['ast', 'trb'] as DraftProfile['enabledCats'] };
        const preferred = rosterPresetProfile(base, 'puntAst');
        const closest = rosterPresetProfile(base, 'balanced');

        expect(closestRosterPresets(eligible, preferred, actual).winners).toEqual(['balanced']);
        expect(rosterStrategyRows(eligible, closest, actual)[0]).toMatchObject({
            percentile: 75,
            action: 'Maintain',
            priority: { label: 'Neutral', weight: 1 }
        });
        expect(rosterStrategyRows(eligible, preferred, actual)[0]).toMatchObject({
            percentile: 75,
            action: 'Strength outside strategy',
            priority: { label: 'Punt', weight: 0 }
        });
    });

    it('distinguishes zero weight, disabled and unsupported categories, and missing strength', () => {
        const unsupported: YahooCategory = { id: 'dd', label: 'DD', key: null, direction: 'higher' };
        const actual = rosterBuild({ pts: 20, ast: 20, fg: 20, ft: 20, blk: null, reb: 90 });
        const rows = rosterStrategyRows([...categories, unsupported], profile, actual);
        const byCategory = new Map(rows.map((row) => [row.category.id, row]));

        expect(byCategory.get('ast')).toMatchObject({ action: 'Improve', priority: { label: 'Custom', weight: 2 } });
        expect(byCategory.get('fg')).toMatchObject({ action: 'Deprioritize', priority: { label: 'Punt', weight: 0 } });
        expect(byCategory.get('ft')).toMatchObject({ action: null, priority: { label: 'Custom', weight: 0 } });
        expect(byCategory.get('blk')).toMatchObject({
            action: 'Roster strength unavailable',
            priority: { label: 'Neutral' }
        });
        expect(byCategory.get('reb')).toMatchObject({ action: null, priority: { label: 'Disabled' } });
        expect(byCategory.get('dd')).toMatchObject({ action: null, priority: { label: 'Unsupported' } });
    });

    it('orders improve categories by actual weight, measured shortfall, then Yahoo order', () => {
        const actual = rosterBuild({ pts: 20, ast: 25, fg: 30, ft: 20, blk: 20 });
        const needs: DraftProfile = { ...profile, stances: { blk: 'need' }, intensity: { blk: 1.5 } };
        const gaps = categories
            .filter(({ id }) => id === 'fg' || id === 'ft')
            .map((category) => ({
                category,
                ownRate: 0.4,
                peerMedian: 0.5,
                peerCount: 3,
                totalPeers: 3,
                margin: -0.1,
                shortfall: 0.1,
                relativeShortfall: 0.25
            }));

        const rows = rosterStrategyRows(categories, needs, actual, gaps);

        expect(rows.map(({ category }) => category.id)).toEqual(['blk', 'fg', 'ft', 'pts', 'ast', 'reb']);
        expect(rows[0]?.priority).toMatchObject({ label: 'Need', weight: 1.5 });
    });
});

describe('preset and scenario fit comparisons', () => {
    const comparison = categories.filter(({ key }) => key === 'pts' || key === 'blk');
    const saved = {
        ...profile,
        enabledCats: ['pts', 'blk'] as DraftProfile['enabledCats'],
        stances: {},
        intensity: {}
    };

    it('finds the closest eligible preset when its saved weights favor the stronger category', () => {
        const actual = rosterBuild({ pts: 0, blk: 100 });

        const preset = closestRosterPresets(comparison, saved, actual);

        expect(preset.winners).toEqual(['stocks']);
        expect(preset.scores.get('stocks')).toBe(100);
        expect(preset.scores.has('puntFt')).toBe(false);
        expect(preset.alternatives).toEqual(['balanced']);
        expect(preset.ranked).toEqual(['stocks', 'balanced', 'guards']);
    });

    it('keeps poor fits browsable and features only the two highest qualifying alternatives', () => {
        const low = closestRosterPresets(comparison, saved, rosterBuild({ pts: 0, blk: 50 }));
        const fullProfile = { ...saved, enabledCats: [...profile.enabledCats, 'trb'] as DraftProfile['enabledCats'] };
        const full = closestRosterPresets(
            categories,
            fullProfile,
            rosterBuild({ pts: 20, ast: 30, fg: 80, ft: 40, blk: 100, reb: 90 })
        );

        expect(low.winners).toEqual(['stocks']);
        expect(low.alternatives).toEqual([]);
        expect(low.ranked).toContain('balanced');

        expect(full.winners).toEqual(['stocks']);
        expect(full.ranked).toEqual(['stocks', 'puntAst', 'puntFt', 'puntFg', 'balanced', 'guards']);
        expect(full.alternatives).toEqual(['puntAst', 'puntFt']);
    });

    it('reports a tie at display precision and withholds comparisons with missing categories', () => {
        const close = rosterBuild({ pts: 50, blk: 50.4 });
        const missing = rosterBuild({ pts: 50, blk: null }, 'partial');

        expect(closestRosterPresets(comparison, saved, close)).toMatchObject({
            winners: ['balanced', 'guards', 'stocks'],
            alternatives: []
        });
        expect(closestRosterPresets(comparison, saved, missing)).toMatchObject({ winners: [], alternatives: [] });
    });

    it('uses measured ranks to explain the focus and punt of a preset', () => {
        const actual = rosterBuild({ pts: 50, fg: 100 / 3, ft: 0, blk: 100 });

        expect(rosterPresetRationale('puntFt', categories, profile, 'me', actual)).toBe(
            'Emphasizes BLK (1st of 4) and punts FT% (4th of 4).'
        );
    });

    it('requires the same peer identities even when both comparisons have equal denominators', () => {
        const build = rosterBuild({ pts: 50, blk: 50 });
        const otherPeers = {
            ...build,
            ranks: build.ranks.map((rank) => (rank.teamKey === 'third' ? { ...rank, teamKey: 'different' } : rank))
        };
        const before = scoreYahooRosterFit(comparison, build, saved);
        const after = scoreYahooRosterFit(comparison, otherPeers, saved);

        expect(comparableRosterFits(before, before)).toBe(true);
        expect(comparableRosterFits(before, after)).toBe(false);
    });
});

describe('category strategy columns', () => {
    it('keeps the gap visible with or without a build and reserves preview for the drawer', () => {
        const actual = rosterBuild({ pts: 10, ast: 95 });
        const render = (saved: DraftProfile | null, preset?: DraftProfile) =>
            renderToStaticMarkup(
                createElement(RosterStrategyComparison, { categories, actual, saved, preset, presetName: 'Fortress' })
            );

        const strategy = render(profile);
        expect(strategy.match(/scope="col"/g)).toHaveLength(4);
        expect(strategy).toContain('Your Build');
        expect(strategy).toContain('Gap');
        expect(strategy).toContain('Improve');
        expect(strategy).not.toContain('Best fit');

        const inferred = render(null);
        expect(inferred.match(/scope="col"/g)).toHaveLength(3);
        expect(inferred).not.toContain('Your Build');
        expect(inferred).toContain('Gap');

        const drawer = render(profile, profile);
        expect(drawer).toContain('Preview');
        expect(drawer).toContain('Fortress');
        expect(drawer).not.toContain('Gap');
    });
});
