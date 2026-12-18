import { describe, expect, it } from 'vitest';
import { matchupInsight, signedGap } from '@/shared/formatting/format-stats';

describe('weekly matchup insights', () => {
    it.each([
        [0.25, 'Narrow lead', 'Close deficit'],
        [0.2501, 'Moderate lead', 'Moderate deficit'],
        [0.4999, 'Moderate lead', 'Moderate deficit'],
        [0.5, 'Large lead', 'Large deficit'],
        [0.7499, 'Large lead', 'Large deficit'],
        [0.75, 'Huge lead', 'Huge deficit'],
        [1, 'Huge lead', 'Huge deficit']
    ] as const)('classifies gaps at %s of the weekly range', (share, lead, deficit) => {
        expect(matchupInsight('ahead', share)?.label).toBe(lead);
        expect(matchupInsight('behind', share)?.label).toBe(deficit);
    });

    it.each([0, 25, 50, 75, 100])('uses the season gradient at %i percent intensity', (percent) => {
        expect(matchupInsight('ahead', percent / 100)?.backgroundColor).toBe(
            `color-mix(in oklch, var(--muted), var(--heat-good) ${percent}%)`
        );
        expect(matchupInsight('behind', percent / 100)?.backgroundColor).toBe(
            `color-mix(in oklch, var(--muted), var(--heat-bad) ${percent}%)`
        );
    });

    it('leaves ties and unmeasured gaps unshaded', () => {
        expect(matchupInsight('tied', 0)).toBeNull();
        expect(matchupInsight('ahead', null)).toBeNull();
        expect(matchupInsight('unavailable', undefined)).toBeNull();
    });
});

describe('weekly matchup margins', () => {
    it('describes lower-is-better stats from the manager’s perspective', () => {
        const turnovers = { id: 'to', key: 'tov', label: 'TO', direction: 'lower' } as const;

        expect(signedGap(turnovers, 2)).toBe('+2');
        expect(signedGap(turnovers, -1)).toBe('-1');
        expect(signedGap(turnovers, 0)).toBe('0');
        expect(signedGap(turnovers, null)).toBe('—');
    });

    it('reports shooting margins in percentage points', () => {
        const shooting = { id: 'fg', key: 'fgPct', label: 'FG%', direction: 'higher' } as const;

        expect(signedGap(shooting, 0.025)).toBe('+2.5%');
        expect(signedGap(shooting, -0.0004)).toBe('-0.04%');
    });
});
