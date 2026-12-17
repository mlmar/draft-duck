import { describe, expect, it } from 'vitest';
import { matchupBackground, matchupMargin } from './format-stats';

describe('weekly matchup shading', () => {
    it('uses yellow for close scores and reaches full color at half the weekly range', () => {
        expect(matchupBackground('ahead', 0.25)).toBe('var(--heat-close)');
        expect(matchupBackground('behind', 0.1)).toBe('var(--heat-close)');

        expect(matchupBackground('ahead', 0.375)).toContain('var(--heat-good) 50%');
        expect(matchupBackground('behind', 0.375)).toContain('var(--heat-bad) 50%');

        expect(matchupBackground('ahead', 0.5)).toBe('var(--heat-good)');
        expect(matchupBackground('behind', 0.9)).toBe('var(--heat-bad)');
    });

    it('leaves ties and unmeasured gaps unshaded', () => {
        expect(matchupBackground('tied', 0)).toBeUndefined();
        expect(matchupBackground('ahead', null)).toBeUndefined();
        expect(matchupBackground('unavailable', undefined)).toBeUndefined();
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
