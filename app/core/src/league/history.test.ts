import { expect, it } from 'vitest';
import { rankSeasonCategories } from './categories.ts';
import { seasonSeries, seasonThrough } from './history.ts';
import type { YahooCategory, YahooMatchup } from './types.ts';

const categories: YahooCategory[] = [
    { id: '1', label: 'PTS', key: 'pts', direction: 'higher' },
    { id: '2', label: 'FG%', key: 'fgPct', direction: 'higher' }
];
const team = { teamKey: 'me', name: 'Me', values: { '1': 0 }, shooting: { fgPct: { made: 1, attempted: 2 } } };
const opponent = { ...team, teamKey: 'them' };

it('weights shooting by attempts and omits incomplete team histories', () => {
    const second = { ...team, values: { '1': 15 }, shooting: { fgPct: { made: 2, attempted: 8 } } };

    const totals = seasonThrough(categories, [[team, opponent], [second]]);

    expect(totals).toHaveLength(1);
    expect(totals[0]?.values).toEqual({ '1': 15, '2': 0.3 });

    const missing = seasonThrough(categories, [[team], [{ ...second, shooting: {}, values: { '1': null } }]]);

    expect(missing[0]?.values).toEqual({ '1': null, '2': null });
});

it('counts only earlier meetings with the selected opponent and respects official tiebreaks', () => {
    const tie: YahooMatchup = {
        categories,
        teams: [team, opponent],
        week: 1,
        startsOn: null,
        endsOn: null,
        coverage: 'complete',
        results: [
            { categoryId: '1', outcome: 'ahead' },
            { categoryId: '2', outcome: 'behind' }
        ]
    };
    const history = [
        tie,
        { ...tie, winner: 'me' },
        { ...tie, teams: [] },
        { ...tie, teams: [team, { ...opponent, teamKey: 'other' }] }
    ];

    expect(seasonSeries(history, 'them', 'me')).toEqual({
        meetings: { wins: 1, losses: 0, ties: 1 },
        categories: { wins: 2, losses: 2, ties: 0 }
    });

    const incomplete: YahooMatchup = { ...tie, results: [{ categoryId: '1', outcome: 'unavailable' }] };

    expect(seasonSeries([incomplete], 'them', 'me')).toBeNull();
});

it('keeps earlier totals in the rankings during a confirmed bye', () => {
    const third = { ...team, teamKey: 'third', values: { '1': 5 } };
    const scored = { ...opponent, values: { '1': 12 } };

    const totals = seasonThrough(
        categories,
        [
            [team, scored],
            [team, third]
        ],
        [new Set(['me', 'them']), new Set(['me', 'third'])]
    );
    const ranks = rankSeasonCategories(categories, totals);

    expect(totals.find((row) => row.teamKey === 'them')?.values['1']).toBe(12);
    expect(ranks).toContainEqual({ teamKey: 'them', categoryId: '1', rank: 1 });
});
