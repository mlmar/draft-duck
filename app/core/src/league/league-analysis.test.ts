import { describe, expect, it } from 'vitest';
import {
    yahooPlayerImpact,
    yahooPlayerPriorityIds,
    analyzeYahooRosterBuild,
    analyzeYahooRosterScenario,
    categoryRankPercentiles,
    compareMatchupCategories,
    compareYahooMatchupGaps,
    compareYahooRosterOpportunities,
    rankSeasonCategories,
    recommendYahooSwaps,
    scoreYahooRosterFit
} from '../index.ts';
import type {
    YahooCategory,
    YahooDropCandidate,
    YahooMatchup,
    YahooPickupCandidate,
    YahooProduction,
    YahooSeason,
    YahooTeamLabSnapshot,
    YahooTeamStats,
    YahooValues
} from './types.ts';
import type { DraftProfile } from '../types.ts';

const points: YahooCategory = { id: '12', label: 'PTS', key: 'pts', direction: 'higher' };
const assists: YahooCategory = { id: '15', label: 'AST', key: 'ast', direction: 'higher' };
const fieldGoals: YahooCategory = { id: '5', label: 'FG%', key: 'fgPct', direction: 'higher' };
const turnovers: YahooCategory = { id: '19', label: 'TOV', key: 'tov', direction: 'lower' };
const profile: DraftProfile = {
    leagueSize: 12,
    draftRounds: 13,
    draftType: 'snake',
    enabledCats: ['pts', 'ast', 'fgPct', 'tov'],
    stances: {}
};

function team(teamKey: string, values: YahooValues): YahooTeamStats {
    return { teamKey, name: teamKey, values };
}

function drop(playerKey: string, values: YahooValues, shooting: YahooProduction['shooting'] = {}): YahooDropCandidate {
    return { playerKey, name: playerKey, positions: ['PG'], values, shooting };
}

function pickup(
    playerKey: string,
    values: YahooValues,
    shooting?: YahooProduction['shooting'],
    availability: YahooPickupCandidate['availability'] = 'free-agent'
): YahooPickupCandidate {
    return {
        ...drop(playerKey, values, shooting),
        availability,
        waiverDate: availability === 'waiver' ? '2026-12-01' : null
    };
}

function season(categories: YahooCategory[], teams: YahooTeamStats[]): YahooSeason {
    return { categories, teams, ranks: rankSeasonCategories(categories, teams), coverage: 'complete' };
}

function matchup(categories: YahooCategory[], teams: YahooTeamStats[]): YahooMatchup {
    return {
        week: 4,
        startsOn: null,
        endsOn: null,
        categories,
        teams,
        results: compareMatchupCategories(categories, teams, 'you'),
        coverage: 'complete'
    };
}

describe('Yahoo credited results', () => {
    it('ranks by direction with competition ties and leaves unavailable teams unranked', () => {
        const categories = [points, fieldGoals, turnovers];
        const teams = [
            team('you', { '12': 110, '5': 0.491, '19': 12 }),
            team('rival-a', { '12': 140, '5': 0.482, '19': 17 }),
            team('rival-b', { '12': 140, '5': 0.491, '19': 12 }),
            team('rival-c', { '12': null, '5': 0.473, '19': 10 })
        ];

        const ranks = rankSeasonCategories(categories, teams);
        const order = (id: string) =>
            ranks.filter(({ categoryId }) => categoryId === id).map(({ teamKey, rank }) => [teamKey, rank]);

        expect(order('12')).toEqual([
            ['rival-a', 1],
            ['rival-b', 1],
            ['you', 3]
        ]);
        expect(order('5')).toEqual([
            ['you', 1],
            ['rival-b', 1],
            ['rival-a', 3],
            ['rival-c', 4]
        ]);
        expect(order('19')).toEqual([
            ['rival-c', 1],
            ['you', 2],
            ['rival-b', 2],
            ['rival-a', 4]
        ]);
    });

    it('recognizes zero and tied values and keeps missing credited matchup statistics unavailable', () => {
        const categories = [points, assists, fieldGoals, turnovers];
        const teams = [
            team('opponent', { '12': 13, '15': 0, '5': 0.49, '19': 4 }),
            team('you', { '12': 12, '15': 1, '5': 0.49, '19': null })
        ];

        expect(compareMatchupCategories(categories, teams, 'you')).toEqual([
            { categoryId: '12', outcome: 'behind' },
            { categoryId: '15', outcome: 'ahead' },
            { categoryId: '5', outcome: 'tied' },
            { categoryId: '19', outcome: 'unavailable' }
        ]);
        expect(
            compareMatchupCategories([turnovers], [team('you', { '19': 0 }), team('opponent', { '19': 4 })], 'you')
        ).toEqual([{ categoryId: '19', outcome: 'ahead' }]);
        expect(compareMatchupCategories([points], teams, 'missing')).toEqual([
            { categoryId: '12', outcome: 'unavailable' }
        ]);
    });
});

describe('Yahoo roster strengths', () => {
    it('grades comparable teams by tied midranks and keeps unranked values unset', () => {
        const categories = [points, assists];
        const teams = [
            team('you', { '12': 50, '15': 2 }),
            team('same', { '12': 50 }),
            team('third', { '12': 30 }),
            team('fourth', { '12': 10 }),
            team('unavailable', {})
        ];

        const percentiles = categoryRankPercentiles(rankSeasonCategories(categories, teams));
        const scoring = percentiles.get('12');

        expect(scoring?.get('you')?.percentile).toBeCloseTo(83.33);
        expect(scoring?.get('same')).toEqual(scoring?.get('you'));
        expect(scoring?.get('fourth')).toEqual({ percentile: 0, comparableTeams: 4 });
        expect(scoring?.has('unavailable')).toBe(false);
        expect(percentiles.get('15')?.get('you')).toEqual({ percentile: 50, comparableTeams: 1 });
    });

    it('uses mean rates and volume-weighted shooting, with no strength from incomparable data', () => {
        const categories = [points, assists, fieldGoals, turnovers];
        const rosters = [
            {
                teamKey: 'you',
                name: 'Your team',
                partial: false,
                players: [
                    drop('volume', { '12': 16, '15': 1, '19': 2 }, { fgPct: { made: 9, attempted: 20 } }),
                    drop('one-shot', { '12': 8, '15': 2, '19': 0 }, { fgPct: { made: 1, attempted: 1 } })
                ]
            },
            {
                teamKey: 'opponent',
                name: 'League opponent',
                partial: true,
                players: [drop('regular', { '12': 12, '19': 3 }, { fgPct: { made: 5, attempted: 10 } })]
            }
        ];

        expect(analyzeYahooRosterBuild(categories, rosters, 'you')).toEqual({
            strengths: { '12': 50, '15': null, '5': 0, '19': 100 },
            coverage: 'partial',
            teams: [
                {
                    teamKey: 'you',
                    name: 'Your team',
                    partial: false,
                    values: { '12': 12, '15': 1.5, '5': 10 / 21, '19': 1 }
                },
                {
                    teamKey: 'opponent',
                    name: 'League opponent',
                    partial: true,
                    values: { '12': 12, '15': null, '5': 0.5, '19': 3 }
                }
            ],
            ranks: [
                { categoryId: '12', teamKey: 'you', rank: 1 },
                { categoryId: '12', teamKey: 'opponent', rank: 1 },
                { categoryId: '5', teamKey: 'opponent', rank: 1 },
                { categoryId: '5', teamKey: 'you', rank: 2 },
                { categoryId: '19', teamKey: 'you', rank: 1 },
                { categoryId: '19', teamKey: 'opponent', rank: 2 }
            ]
        });

        expect(analyzeYahooRosterBuild([assists], rosters, 'you')).toEqual({
            strengths: { '15': null },
            coverage: 'unavailable',
            teams: [
                { teamKey: 'you', name: 'Your team', partial: false, values: { '15': 1.5 } },
                { teamKey: 'opponent', name: 'League opponent', partial: true, values: { '15': null } }
            ],
            ranks: []
        });
    });
});

describe('Yahoo roster scenarios', () => {
    const categories = [points, fieldGoals, turnovers];
    const guard = drop('guard', { '12': 8, '19': 1 }, { fgPct: { made: 1, attempted: 2 } });
    const bench = drop('bench', { '12': 12, '19': 1 }, { fgPct: { made: 4, attempted: 8 } });
    const opponent = drop('opponent-player', { '12': 12, '19': 2 }, { fgPct: { made: 6, attempted: 10 } });
    const snapshot: YahooTeamLabSnapshot = {
        userTeamKey: 'you',
        season: '2026',
        source: 'season',
        categories,
        roster: [guard, bench].map((production) => ({
            playerKey: production.playerKey,
            name: production.name,
            eligiblePositions: production.positions,
            position: production === bench ? 'BN' : 'SG',
            included: true,
            canDrop: true,
            sample: { status: 'ready', production }
        })),
        actual: analyzeYahooRosterBuild(
            categories,
            [
                { teamKey: 'you', name: 'Your team', players: [guard, bench], partial: false },
                { teamKey: 'peer', name: 'Peer', players: [opponent], partial: false }
            ],
            'you'
        )
    };

    it('keeps the trade target on its peer team when scoring the scenario and restores Actual on reset', () => {
        const edited = analyzeYahooRosterScenario(
            snapshot,
            new Map([['guard', { status: 'ready', production: opponent }]])
        );
        const reset = analyzeYahooRosterScenario(snapshot, new Map());

        expect(edited.teams[1]).toBe(snapshot.actual.teams[1]);
        expect(edited.teams[0]?.values).toEqual({ '12': 12, '19': 1.5, '5': 10 / 18 });
        expect(edited.strengths).toEqual({ '12': 50, '19': 100, '5': 0 });
        expect(reset).toBe(snapshot.actual);
        expect(snapshot.actual.strengths).toEqual({ '12': 0, '19': 100, '5': 0 });
    });

    it('does not improve a category by dropping a replacement with missing inputs', () => {
        const partial = analyzeYahooRosterScenario(
            snapshot,
            new Map([['bench', { status: 'ready', production: { values: { '12': 20, '19': 0 }, shooting: {} } }]])
        );
        const noGames = analyzeYahooRosterScenario(snapshot, new Map([['bench', { status: 'no-games' }]]));

        expect(partial.strengths).toEqual({ '12': 100, '19': 100, '5': null });
        expect(partial.coverage).toBe('partial');
        expect(noGames.strengths).toEqual({ '12': null, '19': null, '5': null });
        expect(noGames.coverage).toBe('unavailable');
    });
});

describe('Yahoo swap recommendations', () => {
    it('uses different season and matchup deficits on the same player pool', () => {
        const categories = [points, assists];
        const outgoing = drop('current', { '12': 10, '15': 4 });
        const candidates = [
            pickup('scorer', { '12': 16, '15': 4 }),
            pickup('passer', { '12': 10, '15': 7 }, undefined, 'waiver')
        ];
        const input = {
            profile,
            userTeamKey: 'you',
            roster: [outgoing],
            drops: [outgoing],
            pickups: candidates,
            season: season(categories, [
                team('you', { '12': 100, '15': 50 }),
                team('a', { '12': 150, '15': 40 }),
                team('b', { '12': 140, '15': 30 }),
                team('c', { '12': 130, '15': 30 })
            ]),
            matchup: matchup(categories, [team('you', { '12': 15, '15': 4 }), team('rival', { '12': 11, '15': 5 })])
        };

        const bySeason = recommendYahooSwaps({ ...input, view: 'season' });
        const byMatchup = recommendYahooSwaps({ ...input, view: 'matchup' });

        expect(bySeason.coverage).toBe('complete');
        expect(bySeason.recommendations).toEqual([
            {
                pickup: candidates[0],
                drop: outgoing,
                improvements: [{ categoryId: '12', label: 'PTS', before: 10, after: 16, delta: 6 }],
                tradeoffs: []
            }
        ]);
        expect(byMatchup.recommendations).toEqual([
            {
                pickup: candidates[1],
                drop: outgoing,
                improvements: [{ categoryId: '15', label: 'AST', before: 4, after: 7, delta: 3 }],
                tradeoffs: []
            }
        ]);
    });

    it('prices tradeoffs through quiz weights and zeroes a punt even with stale intensity', () => {
        const outgoing = drop('current', { '12': 10, '15': 6 });
        const candidate = pickup('scorer', { '12': 16, '15': 2 });
        const input = {
            view: 'matchup' as const,
            userTeamKey: 'you',
            roster: [outgoing],
            drops: [outgoing],
            pickups: [candidate],
            matchup: matchup(
                [points, assists],
                [team('you', { '12': 10, '15': 6 }), team('rival', { '12': 20, '15': 8 })]
            )
        };

        const protectingAssists = recommendYahooSwaps({
            ...input,
            profile: { ...profile, stances: { ast: 'need' }, intensity: { ast: 3, pts: 1 } }
        });
        const puntingAssists = recommendYahooSwaps({
            ...input,
            profile: { ...profile, stances: { ast: 'punt' }, intensity: { ast: 3, pts: 1 } }
        });

        expect(protectingAssists.recommendations).toEqual([]);
        expect(protectingAssists.emptyReason).toBe('no-positive-swaps');
        expect(puntingAssists.recommendations[0]?.pickup).toBe(candidate);
        expect(puntingAssists.recommendations[0]?.tradeoffs).toEqual([
            { categoryId: '15', label: 'AST', before: 6, after: 2, delta: -4 }
        ]);
    });

    it('applies shooting makes and attempts over the roster, including a locked player and a non-shooter', () => {
        const outgoing = drop('current', { '5': 0.6 }, { fgPct: { made: 6, attempted: 10 } });
        const protectedPlayer = drop('locked', { '5': 0.5 }, { fgPct: { made: 10, attempted: 20 } });
        const nonShooter = drop('non-shooter', { '5': null }, { fgPct: { made: 0, attempted: 0 } });
        const lowVolume = pickup('single-shot', { '5': 1 }, { fgPct: { made: 1, attempted: 1 } });
        const highVolume = pickup('volume', { '5': 0.7 }, { fgPct: { made: 7, attempted: 10 } });

        const result = recommendYahooSwaps({
            view: 'matchup',
            profile,
            userTeamKey: 'you',
            roster: [outgoing, protectedPlayer, nonShooter],
            drops: [outgoing],
            pickups: [lowVolume, highVolume],
            matchup: matchup([fieldGoals], [team('you', { '5': 0.48 }), team('rival', { '5': 0.51 })])
        });

        expect(result.recommendations.map(({ pickup }) => pickup.playerKey)).toEqual(['volume']);
        const change = result.recommendations[0]?.improvements[0];
        expect(change?.before).toBeCloseTo(16 / 30);
        expect(change?.after).toBeCloseTo(17 / 30);
        expect(change?.delta).toBeCloseTo(1 / 30);
    });

    it('omits missing inputs while screening ineligible pairs and roster identities', () => {
        const outgoing = drop('current', { '12': 6, '19': 3 }, { fgPct: { made: 2, attempted: 4 } });
        const locked = drop('locked', { '12': 50, '19': 0 });
        const candidate = pickup('available', { '12': 10, '19': 1 });
        const input = {
            view: 'matchup' as const,
            profile,
            userTeamKey: 'you',
            roster: [outgoing, locked],
            drops: [drop('out-of-league', {}), outgoing],
            pickups: [pickup('locked', { '12': 50, '19': 0 }), pickup('wrong-slot', { '12': 100, '19': 0 }), candidate],
            isEligiblePair: (pickup: YahooPickupCandidate) => pickup.playerKey !== 'wrong-slot',
            matchup: matchup(
                [points, fieldGoals, turnovers],
                [team('you', { '12': 12, '5': 0.4, '19': 4 }), team('rival', { '12': 15, '5': 0.5, '19': 2 })]
            )
        };

        const result = recommendYahooSwaps(input);

        expect(result.coverage).toBe('partial');
        expect(result.coverageReasons).toEqual(['player-stats']);
        expect(result.recommendations).toEqual([
            {
                pickup: candidate,
                drop: outgoing,
                improvements: [
                    { categoryId: '12', label: 'PTS', before: 6, after: 10, delta: 4 },
                    { categoryId: '19', label: 'TOV', before: 3, after: 1, delta: -2 }
                ],
                tradeoffs: []
            }
        ]);
        const percentagesOnly = recommendYahooSwaps({ ...input, profile: { ...profile, enabledCats: ['fgPct'] } });
        expect(percentagesOnly).toEqual({
            recommendations: [],
            coverage: 'unavailable',
            coverageReasons: ['player-stats']
        });
    });

    it('does not manufacture a season weakness from missing opponents or a non-trailing matchup category', () => {
        const outgoing = drop('current', { '12': 6 });
        const input = {
            profile,
            userTeamKey: 'you',
            roster: [outgoing],
            drops: [outgoing],
            pickups: [pickup('available', { '12': 10 })]
        };
        const missing = season(
            [points],
            [team('rival', { '12': 20 }), team('you', { '12': 10 }), team('unknown-a', {}), team('unknown-b', {})]
        );
        const tiedMatchup = matchup([points], [team('you', { '12': 20 }), team('rival', { '12': 20 })]);

        expect(recommendYahooSwaps({ ...input, view: 'season', season: { ...missing, coverage: 'partial' } })).toEqual({
            recommendations: [],
            coverage: 'partial',
            coverageReasons: ['credited-results'],
            emptyReason: 'no-targets'
        });
        expect(recommendYahooSwaps({ ...input, view: 'matchup', matchup: tiedMatchup })).toEqual({
            recommendations: [],
            coverage: 'complete',
            emptyReason: 'no-targets'
        });
    });

    it('reports whether the build or either side of an eligible swap is missing', () => {
        const current = drop('current', { '12': 10 });
        const candidate = pickup('available', { '12': 20 });
        const input = {
            view: 'matchup' as const,
            profile,
            userTeamKey: 'you',
            roster: [current],
            drops: [current],
            pickups: [candidate],
            matchup: matchup([points], [team('you', { '12': 10 }), team('opponent', { '12': 20 })])
        };

        const unsupported = recommendYahooSwaps({ ...input, profile: { ...profile, enabledCats: ['ast'] } });
        const noDrops = recommendYahooSwaps({ ...input, drops: [] });
        const noPickups = recommendYahooSwaps({ ...input, pickups: [pickup(current.playerKey, current.values)] });
        const incompatible = recommendYahooSwaps({ ...input, isEligiblePair: () => false });

        expect(unsupported.emptyReason).toBe('no-weighted-categories');
        expect(noDrops.emptyReason).toBe('no-drops');
        expect(noPickups.emptyReason).toBe('no-pickups');
        expect(incompatible.emptyReason).toBe('no-compatible-pairs');

        const workable = recommendYahooSwaps(input);
        expect(workable.recommendations[0]?.pickup).toBe(candidate);
        expect(workable.emptyReason).toBeUndefined();
    });
});

describe('weekly matchup gaps', () => {
    const categories = [points, assists, fieldGoals, turnovers];
    const teams = [
        team('you', { '12': 4, '15': 0, '5': 0.45, '19': 4 }),
        team('opponent', { '12': 5, '15': 0, '5': 0.5, '19': 2 }),
        team('peer-1', { '12': 6, '15': 2, '5': 0.55, '19': 3 }),
        team('peer-2', { '12': 2, '15': 4, '5': 0.5, '19': 2 })
    ];

    it('uses official decisions without inferring a lead from conflicting or rounded totals', () => {
        const scoring = [fieldGoals, points, assists, turnovers];
        const rows = [
            team('you', { 5: 0.5, 12: 10, 15: 9, 19: 2 }),
            team('other', { 5: 0.5, 12: 20, 15: 7, 19: 4 }),
            team('third', { 5: 0.4, 12: 8, 15: 3, 19: 6 }),
            team('fourth', { 5: 0.6, 12: 30, 15: 4, 19: 1 })
        ];
        const result = matchup(scoring, rows.slice(0, 2));
        result.weeklyRanks = season(scoring, rows);

        const winners = new Map([
            ['5', 'you'],
            ['12', 'you'],
            ['15', null]
        ]);
        result.results = compareMatchupCategories(scoring, result.teams, 'you', winners);
        const gaps = compareYahooMatchupGaps(result, 'you');

        expect(gaps.map((gap) => gap.outcome)).toEqual(['ahead', 'ahead', 'tied', 'ahead']);
        expect(gaps.map((gap) => gap.margin)).toEqual([0, -10, 2, 2]);
        expect(gaps.map((gap) => gap.rangeShare)).toEqual([null, null, null, 0.4]);
    });

    it('uses inclusive bands, respects stat direction, and leaves credited ties unclassified', () => {
        const result = matchup(categories, teams.slice(0, 2));
        result.weeklyRanks = season(categories, teams);

        const [pts, ast, fg, tov] = compareYahooMatchupGaps(result, 'you');

        expect(pts).toMatchObject({ outcome: 'behind', margin: -1, rangeShare: 0.25, band: 'close-deficit' });
        expect(ast).toMatchObject({ outcome: 'tied', margin: 0, band: null });
        expect(fg?.margin).toBeCloseTo(-0.05);
        expect(fg?.band).toBe('large-deficit');
        expect(tov).toMatchObject({ outcome: 'behind', margin: -2, band: 'large-deficit' });
    });

    it('keeps observed margins with sparse coverage without inventing a range', () => {
        const result = matchup(categories, [teams[0]!, team('opponent', { '12': 5, '15': null, '19': 8 })]);
        result.weeklyRanks = season(categories, teams.slice(0, 3));

        const [pts, ast, fg, tov] = compareYahooMatchupGaps(result, 'you');

        expect(pts).toMatchObject({ margin: -1, measuredTeams: 3, rangeShare: null, band: null });
        expect(ast).toMatchObject({ margin: null, band: null });
        expect(fg).toMatchObject({ margin: null, band: null });
        expect(tov).toMatchObject({ outcome: 'ahead', margin: 4, rangeShare: null, band: null });
    });

    it('labels narrow and wide leads using the available distinct team rows', () => {
        const result = matchup(categories, teams.slice(0, 2).reverse());
        result.results = compareMatchupCategories(categories, result.teams, 'opponent');
        result.weeklyRanks = { ...season(categories, teams), coverage: 'partial' };

        const [pts, , fg] = compareYahooMatchupGaps(result, 'opponent');

        expect(pts).toMatchObject({ outcome: 'ahead', margin: 1, measuredTeams: 4, band: 'narrow-lead' });
        expect(fg?.band).toBe('wide-lead');
    });

    it('requires the credited pair in the comparison and excludes duplicate keys before reading values', () => {
        const result = matchup(categories, teams.slice(0, 2));
        const duplicate = team('peer-1', { '12': null });
        result.weeklyRanks = season(categories, [...teams, duplicate]);

        expect(compareYahooMatchupGaps(result, 'you')[0]).toMatchObject({ measuredTeams: 3, rangeShare: null });

        result.weeklyRanks = season(categories, [team('you', { '12': 8 }), ...teams.slice(1)]);

        expect(compareYahooMatchupGaps(result, 'you')[0]).toMatchObject({ margin: -1, rangeShare: null });
    });

    it('omits flat and unknown-week scales and preserves the raw gap in an unmapped category', () => {
        const other: YahooCategory = { id: '99', label: 'DD', key: null, direction: 'higher' };
        const values = [0, 0, 0, 0].map((pts, index) => ({ '12': pts, '99': index }));
        const weeklyTeams = teams.map(({ teamKey }, index) => team(teamKey, values[index]!));
        const result = matchup([points, other], weeklyTeams.slice(0, 2));
        result.weeklyRanks = season(result.categories, weeklyTeams);

        const [flat, unmapped] = compareYahooMatchupGaps(result, 'you');
        expect(flat).toMatchObject({ outcome: 'tied', margin: 0, measuredTeams: 4, rangeShare: null });
        expect(unmapped).toMatchObject({ margin: -1, rangeShare: null, band: null });

        result.week = null;
        expect(compareYahooMatchupGaps(result, 'you')[0]?.measuredTeams).toBe(0);
        expect(compareYahooMatchupGaps(matchup([points], []), 'you')[0]).toMatchObject({ margin: null });
    });

    it('documents how a league outlier changes the descriptive scale for the same raw deficit', () => {
        const rates = [45, 50, 30, 40, 42, 53, 55, 60];
        const result = matchup(
            [assists],
            rates.slice(0, 2).map((rate, index) => team(teams[index]!.teamKey, { '15': rate }))
        );
        const setSpread = (values: number[]) => {
            result.weeklyRanks = season(
                [assists],
                values.map((rate, index) => team(teams[index]?.teamKey ?? `peer-${index}`, { '15': rate }))
            );
        };

        setSpread(rates);
        const [before] = compareYahooMatchupGaps(result, 'you');
        setSpread([...rates.slice(0, -1), 100]);
        const [after] = compareYahooMatchupGaps(result, 'you');

        expect(before?.margin).toBe(-5);
        expect(after?.margin).toBe(-5);
        expect(before?.rangeShare).toBeCloseTo(5 / 30);
        expect(after?.rangeShare).toBeCloseTo(5 / 70);
    });
});

describe('current roster opportunities', () => {
    const blocks: YahooCategory = { id: '18', label: 'BLK', key: 'blk', direction: 'higher' };

    function buildFrom(categories: YahooCategory[], rates: YahooValues[]) {
        return analyzeYahooRosterBuild(
            categories,
            rates.map((values, index) => ({
                teamKey: index === 0 ? 'you' : `peer-${index}`,
                name: `Team ${index}`,
                players: [{ values, shooting: {} }],
                partial: false
            })),
            'you'
        );
    }

    it('treats decimal median ties as zero while preserving small leads and deficits', () => {
        const categories = [points, turnovers];
        const peers = [1, 1.1, 1.3, 2].map((rate) => ({ '12': rate, '19': rate }));
        const tied = buildFrom(categories, [{ '12': 1.2, '19': 1.2 }, ...peers]);
        const aheadOnPoints = buildFrom(categories, [{ '12': 1.2001, '19': 1.2001 }, ...peers]);

        const ties = compareYahooRosterOpportunities(tied, categories, 'you');
        const [lead, deficit] = compareYahooRosterOpportunities(aheadOnPoints, categories, 'you');

        expect(ties).toHaveLength(2);
        for (const row of ties) {
            expect(row).toMatchObject({ margin: 0, shortfall: 0, relativeShortfall: 0 });
        }

        expect(lead?.margin).toBeCloseTo(0.0001, 12);
        expect(deficit?.margin).toBeCloseTo(-0.0001, 12);
        expect(deficit?.shortfall).toBeCloseTo(0.0001, 12);
    });

    it('orders shortfalls by relative peer spread rather than by rank or raw units', () => {
        const categories = [blocks, assists];
        const astPeers = [3, 4, 4.2, 4.5, 4.6, 5, 5.4, 5.6, 5.7, 5.8, 6];
        const build = buildFrom(categories, [
            { '15': 4.7, '18': 0.4 },
            ...astPeers.map((ast, index) => ({ '15': ast, '18': (7 + index) / 10 }))
        ]);

        const [ast, blk] = compareYahooRosterOpportunities(build, categories, 'you');

        expect(build.ranks).toEqual(
            expect.arrayContaining([
                { categoryId: assists.id, teamKey: 'you', rank: 7 },
                { categoryId: blocks.id, teamKey: 'you', rank: 12 }
            ])
        );
        expect(ast).toMatchObject({ category: assists, ownRate: 4.7, peerMedian: 5, peerCount: 11, totalPeers: 11 });
        expect(ast?.relativeShortfall).toBeCloseTo(0.1);
        expect(blk?.relativeShortfall).toBeCloseTo(0.8);
    });

    it('uses an even peer median and measures the turnover reduction required', () => {
        const categories = [points, turnovers];
        const build = buildFrom(categories, [
            { '12': 4, '19': 4 },
            { '12': 0, '19': 0 },
            { '12': 2, '19': 2 },
            { '12': 6, '19': 3 },
            { '12': 7, '19': 5 }
        ]);

        const [pts, tov] = compareYahooRosterOpportunities(build, categories, 'you');

        expect(pts).toMatchObject({ peerMedian: 4, margin: 0, shortfall: 0, relativeShortfall: 0 });
        expect(tov).toMatchObject({ peerMedian: 2.5, margin: -1.5, shortfall: 1.5, relativeShortfall: 0.3 });
    });

    it('reports raw shortfalls on flat peers and withholds benchmarks on insufficient or partial evidence', () => {
        const categories = [assists, turnovers];
        const build = buildFrom(categories, [
            { '15': 0, '19': 8 },
            { '15': 2, '19': 2 },
            { '15': 2, '19': null },
            { '15': 2, '19': 5 },
            { '15': 50, '19': 0 }
        ]);
        build.teams[4]!.partial = true;
        const [ast, tov] = compareYahooRosterOpportunities(build, categories, 'you');

        expect(ast).toMatchObject({
            peerCount: 3,
            totalPeers: 4,
            peerMedian: 2,
            shortfall: 2,
            relativeShortfall: null
        });
        expect(tov).toMatchObject({ peerCount: 2, totalPeers: 4, peerMedian: null, margin: null, shortfall: null });

        build.teams[0]!.partial = true;
        expect(compareYahooRosterOpportunities(build, categories, 'you')[0]?.shortfall).toBeNull();
    });

    it('uses the shooting ratio already measured with makes and attempts', () => {
        const build = analyzeYahooRosterBuild(
            [fieldGoals],
            [
                {
                    teamKey: 'you',
                    name: 'You',
                    partial: false,
                    players: [
                        { values: {}, shooting: { fgPct: { made: 1, attempted: 1 } } },
                        { values: {}, shooting: { fgPct: { made: 3, attempted: 9 } } }
                    ]
                },
                ...[3, 5, 6].map((made) => ({
                    teamKey: `peer-${made}`,
                    name: 'Peer',
                    partial: false,
                    players: [{ values: {}, shooting: { fgPct: { made, attempted: 10 } } }]
                }))
            ],
            'you'
        );

        const [fg] = compareYahooRosterOpportunities(build, [fieldGoals], 'you');

        expect(fg).toMatchObject({ ownRate: 0.4, peerMedian: 0.5 });
        expect(fg?.shortfall).toBeCloseTo(0.1);
    });
});

describe('weighted roster verdict', () => {
    const categories = [points, assists];
    const build = analyzeYahooRosterBuild(
        categories,
        [
            { teamKey: 'you', name: 'You', partial: false, players: [{ values: { '12': 10, '15': 3 }, shooting: {} }] },
            {
                teamKey: 'peer',
                name: 'Peer',
                partial: false,
                players: [{ values: { '12': 3, '15': 10 }, shooting: {} }]
            }
        ],
        'you'
    );

    it('uses priority weights and the existing thirds for the verdict', () => {
        const strong = { ...profile, stances: { pts: 'custom' } as const, intensity: { pts: 2 } };
        const poor = { ...profile, stances: { ast: 'custom' } as const, intensity: { ast: 2 } };

        expect(scoreYahooRosterFit(categories, build, strong)).toMatchObject({
            score: 200 / 3,
            verdict: 'Strong fit',
            coverage: 'complete'
        });
        expect(scoreYahooRosterFit(categories, build, poor)).toMatchObject({ score: 100 / 3, verdict: 'Poor fit' });
        expect(scoreYahooRosterFit(categories, build, profile)).toMatchObject({ score: 50, verdict: 'Moderate fit' });
    });

    it('flags partial peers and requires measurements in every weighted category', () => {
        const partial = {
            ...build,
            teams: [...build.teams, { teamKey: 'missing', name: 'Missing', partial: true, values: {} }]
        };
        const missing = { ...partial, strengths: { ...partial.strengths, '15': null } };

        expect(scoreYahooRosterFit(categories, partial, profile)).toMatchObject({ score: 50, coverage: 'partial' });
        expect(scoreYahooRosterFit(categories, missing, profile)).toMatchObject({
            score: null,
            coverage: 'unavailable'
        });
        expect(scoreYahooRosterFit(categories, undefined, profile).verdict).toBe('Fit unavailable');
    });
});

describe('player impact within the roster', () => {
    const noPriorities = yahooPlayerPriorityIds([], null);
    const categories = [fieldGoals, points, assists, turnovers];
    const player = drop('guard', { '12': 25, '15': 8, '19': 1 }, { fgPct: { made: 6, attempted: 10 } });
    const rates = { '5': 0.5, '12': 18, '15': 4, '19': 2 };

    it('keeps players tied with a calculated decimal average neutral in either direction', () => {
        const stats = [points, turnovers];
        const players = [1, 1.1, 1.2].map((rate) => ({ values: { '12': rate, '19': rate }, shooting: {} }));
        const team = { teamKey: 'you', name: 'You', players, partial: false };
        const build = analyzeYahooRosterBuild(stats, [team], 'you');

        const impact = yahooPlayerImpact(stats, players[1]!, build.teams[0]!.values, new Set(['12', '19']));

        expect(impact).toEqual({ strengths: [], weaknesses: [], unavailablePriorities: [] });
    });

    it('puts saved priorities first and caps strengths in display order', () => {
        const saved: DraftProfile = { ...profile, intensity: { tov: 1.5, pts: 2 }, stances: { pts: 'punt' } };

        expect(
            yahooPlayerImpact(categories, player, rates, yahooPlayerPriorityIds(categories, saved))?.strengths
        ).toEqual([
            { category: turnovers, priority: true },
            { category: fieldGoals, priority: false },
            { category: points, priority: false }
        ]);
        expect(
            yahooPlayerImpact(categories, player, rates, noPriorities)?.strengths.map((row) => row.category)
        ).toEqual([fieldGoals, points, assists]);
    });

    it('reports all weaker priorities, accounting for attempts and lower-is-better stats', () => {
        const priorities = yahooPlayerPriorityIds(categories, {
            ...profile,
            intensity: { fgPct: 2, pts: 2, ast: 2, tov: 2 }
        });
        const betterRoster = { '5': 0.7, '12': 27, '15': 9, '19': 0.5 };

        expect(yahooPlayerImpact(categories, player, betterRoster, priorities)?.weaknesses).toEqual(categories);
        expect(yahooPlayerImpact(categories, player, rates, priorities)?.weaknesses).toEqual([]);
    });

    it('excludes punts, disabled categories, neutral weights, ties and unmeasured rates', () => {
        const priorities = yahooPlayerPriorityIds(categories, {
            ...profile,
            enabledCats: ['pts', 'ast', 'tov'],
            intensity: { fgPct: 2, pts: 2, tov: 1.5 },
            stances: { pts: 'punt' }
        });

        expect([...priorities]).toEqual([turnovers.id]);
        expect(yahooPlayerImpact(categories, player, { '12': 30, '15': 10, '19': 1 }, priorities)?.weaknesses).toEqual(
            []
        );
        expect(yahooPlayerImpact(categories, player, { '12': 30 }, priorities)?.unavailablePriorities).toEqual([
            turnovers
        ]);
    });

    it('distinguishes missing evidence from ties and recomputes against changed rates', () => {
        const noShots = drop('wing', { '5': 1 }, { fgPct: { made: 0, attempted: 0 } });

        expect(yahooPlayerImpact(categories, noShots, rates, noPriorities)).toBeNull();
        expect(yahooPlayerImpact(categories, player, {}, noPriorities)).toBeNull();

        expect(yahooPlayerImpact(categories, player, { '12': 25, '19': 0.5 }, noPriorities)?.strengths).toEqual([]);
        expect(yahooPlayerImpact(categories, player, { '12': 24 }, noPriorities)?.strengths).toEqual([
            { category: points, priority: false }
        ]);
    });
});
