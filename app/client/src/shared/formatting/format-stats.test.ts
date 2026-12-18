import { describe, expect, it } from 'vitest';
import { matchupInsight, matchupMargin } from '@/shared/formatting/format-stats';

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

    it('interpolates from yellow to the appropriate heat color and deeper shade', () => {
        expect(matchupInsight('ahead', 0.25)?.backgroundColor).toBe('var(--heat-close)');
        expect(matchupInsight('behind', 0.1)?.backgroundColor).toBe('var(--heat-close)');

        expect(matchupInsight('ahead', 0.375)?.backgroundColor).toContain('var(--heat-good) 50%');
        expect(matchupInsight('behind', 0.375)?.backgroundColor).toContain('var(--heat-bad) 50%');

        expect(matchupInsight('ahead', 0.625)?.backgroundColor).toContain('var(--gap-lead) 50%');
        expect(matchupInsight('behind', 0.9)?.backgroundColor).toBe('var(--gap-deficit)');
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

        expect(matchupMargin(turnovers, 2)).toBe('Ahead with 2 fewer');
        expect(matchupMargin(turnovers, -1)).toBe('Behind with 1 more');
        expect(matchupMargin(turnovers, 0)).toBe('Tied');
        expect(matchupMargin(turnovers, null)).toBe('Gap unavailable');
    });

    it('reports shooting margins in percentage points', () => {
        const shooting = { id: 'fg', key: 'fgPct', label: 'FG%', direction: 'higher' } as const;

        expect(matchupMargin(shooting, 0.025)).toBe('Ahead by 2.5 pp');
        expect(matchupMargin(shooting, -0.0004)).toBe('Behind by <0.1 pp');
    });
});
