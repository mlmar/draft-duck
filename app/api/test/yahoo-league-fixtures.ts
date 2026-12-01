const leagueKeys = ['461.l.1200', '461.l.1201'];

function items(key: string, entries: unknown[]) {
    return {
        ...Object.fromEntries(entries.map((entry, index) => [index, { [key]: entry }])),
        count: entries.length
    };
}

function stats(points: number, turnovers: number, fgPercent: string, shooting: string, games?: number) {
    const values: [number, number | string][] = [
        [12, points],
        [19, turnovers],
        [5, fgPercent],
        [9004003, shooting]
    ];
    if (games !== undefined) values.push([0, games]);

    return {
        coverage_type: 'season',
        season: '2026',
        stats: values.map(([stat_id, value]) => ({ stat: { stat_id, value } }))
    };
}

const categoryStats = [
    { stat: { stat_id: 12, display_name: 'PTS', sort_order: '1' } },
    { stat: { stat_id: 19, display_name: 'TO', sort_order: '0' } },
    { stat: { stat_id: 5, display_name: 'FG%', sort_order: '1' } },
    { stat: { stat_id: 9004003, display_name: 'FGM/A', is_only_display_stat: '1' } }
];
const gameStats = [{ stat: { stat_id: 0, display_name: 'GP' } }, ...categoryStats];

function player(
    id: number,
    full: string,
    production: ReturnType<typeof stats>,
    options: { position?: string; selected?: string; undroppable?: boolean; locked?: boolean; waiverDate?: string } = {}
) {
    const { position = 'SG', selected = 'BN', undroppable = false, locked = false, waiverDate } = options;
    return [
        [
            { player_key: `461.p.${id}` },
            { name: { full } },
            { eligible_positions: [{ position }] },
            { is_undroppable: undroppable ? '1' : '0' },
            { is_locked: locked ? '1' : '0' }
        ],
        { selected_position: [{ coverage_type: 'date', position: selected }] },
        { player_stats: production },
        ...(waiverDate ? [{ ownership: { ownership_type: 'waivers', waiver_date: waiverDate } }] : [])
    ];
}

const ownPlayers = [
    player(10, 'Fixture Guard', stats(50, 40, '.400', '16/40', 10)),
    player(11, 'Fixture Locked Center', stats(300, 10, '.550', '110/200', 10), {
        position: 'C',
        selected: 'C',
        locked: true
    }),
    player(12, 'Fixture Undroppable Wing', stats(250, 10, '.600', '60/100', 10), {
        position: 'SF',
        selected: 'SF',
        undroppable: true
    })
];
const otherPlayers = [
    player(20, 'Fixture Opponent Center', stats(250, 10, '.600', '60/100', 10), { position: 'C', selected: 'C' })
];
const freeAgent = player(30, 'Fixture Free Agent', stats(280, 10, '.600', '60/100', 10));
const waiver = player(31, 'Fixture Waiver Player', stats(400, 10, '.650', '65/100', 10), {
    position: 'PF',
    waiverDate: '2026-11-30'
});

export type YahooFixtureOptions = {
    empty?: boolean;
    format?: string;
    moreCategories?: boolean;
    absentMatchup?: boolean;
    missingSeasonStats?: boolean;
    seasonCoverage?: string;
    reportedSeason?: string;
    malformedMatchup?: 'wrong-team' | 'duplicate-team' | 'wrong-week';
    paginated?: boolean;
    indexedRoster?: boolean;
    indexedScoreboard?: boolean;
    indexedTeamStats?: boolean;
    sparsePlayerSamples?: boolean;
    missingRosterSample?: boolean;
    missingEligibleSample?: boolean;
    conflictingAvailability?: boolean;
};

export function yahooLeagueFixture(path: string, options: YahooFixtureOptions = {}) {
    const league = (leagueKey: string, ...subresources: object[]) => [
        [
            { league_key: leagueKey },
            { name: leagueKey === leagueKeys[0] ? 'Stub NBA League' : 'Second Stub League' },
            { num_teams: 2 },
            { season: '2026' }
        ],
        ...subresources
    ];
    const team = (teamKey: string, name: string, ...subresources: object[]) => [
        [{ team_key: teamKey }, { name }],
        ...subresources
    ];
    const roster = (entries: unknown[]) => {
        const players = items('player', entries);
        if (options.indexedRoster) return { 0: { players }, coverage_type: 'date', is_editable: '1' };

        return [{ is_editable: '1' }, { players }];
    };

    const leagueKey = path.match(/(\d+\.l\.\d+)/)?.[1] ?? leagueKeys[0]!;
    const ownedTeamKey = `${leagueKey}.t.1`;
    const opponentKey = `${leagueKey}.t.2`;
    const yourTeam = 'Your Fixture Team';
    const opponent = 'Fixture Opponent';
    const rosterPlayers = [...ownPlayers];
    if (options.sparsePlayerSamples) {
        rosterPlayers.push(
            player(13, 'Fixture Reserve', stats(0, 0, '-', '-'), { selected: 'IL' }),
            player(14, 'Fixture No Games', stats(0, 0, '-', '-', 0))
        );
    }
    if (options.missingRosterSample) rosterPlayers.push(player(15, 'Fixture Missing Sample', stats(0, 0, '-', '-')));
    const extraCategories = options.moreCategories
        ? [
              { stat: { stat_id: 10, display_name: '3PTM', sort_order: '1' } },
              { stat: { stat_id: 17, display_name: 'ST', sort_order: '1' } }
          ]
        : [];
    const settings = {
        scoring_type: options.format ?? 'head',
        stat_categories: { stats: [...categoryStats, ...extraCategories] },
        roster_positions: [
            { roster_position: { position: 'SG', count: 1 } },
            { roster_position: { position: 'C', count: 1 } },
            { roster_position: { position: 'BN', count: 2 } }
        ]
    };

    const signedInUser = 'users;use_login=1/games;game_codes=nba';
    let fantasyContent;
    if (path === `${signedInUser}/leagues` || path === `${signedInUser}/teams`) {
        const gameChildren = path.endsWith('/leagues')
            ? {
                  leagues: items(
                      'league',
                      leagueKeys.map((key) => league(key))
                  )
              }
            : {
                  teams: items(
                      'team',
                      leagueKeys.map((key) => team(`${key}.t.1`, yourTeam))
                  )
              };
        const nba = [[{ code: 'nba' }, { game_key: '461' }], gameChildren];
        // Another sport must never confer authority, even when it carries a matching key.
        const nfl = [
            [{ code: 'nfl' }, { game_key: '123' }],
            {
                leagues: items('league', [league('123.l.321')]),
                teams: items('team', [team('123.l.321.t.1', 'Football fixture')])
            }
        ];
        const games = items('game', options.empty ? [] : [nba, nfl]);
        fantasyContent = { users: items('user', [[{ guid: 'fixture-only' }, { games }]]) };
    } else if (path.endsWith('/settings')) {
        fantasyContent = { league: league(leagueKey, { settings: [settings] }) };
    } else if (path.endsWith('/teams/roster')) {
        const teams = items('team', [
            team(ownedTeamKey, yourTeam, { roster: roster(rosterPlayers) }),
            team(opponentKey, opponent, { roster: roster(otherPlayers) })
        ]);
        fantasyContent = { league: league(leagueKey, { teams }) };
    } else if (path.endsWith('/teams/stats')) {
        const teamStats = options.missingSeasonStats
            ? { stats: [] }
            : {
                  ...stats(100, 35, '.450', '45/100'),
                  coverage_type: options.seasonCoverage ?? 'season',
                  season: options.reportedSeason ?? '2026'
              };
        const teams = items('team', [
            team(ownedTeamKey, yourTeam, { team_stats: options.indexedTeamStats ? { 0: teamStats } : teamStats }),
            team(opponentKey, opponent, { team_stats: stats(150, 20, '.500', '50/100') })
        ]);
        fantasyContent = { league: league(leagueKey, { teams }) };
    } else if (path.endsWith('/scoreboard')) {
        let matchupOpponentKey = opponentKey;
        if (options.malformedMatchup === 'wrong-team') matchupOpponentKey = '461.l.9999.t.2';
        if (options.malformedMatchup === 'duplicate-team') matchupOpponentKey = ownedTeamKey;

        const teams = items('team', [
            team(ownedTeamKey, yourTeam, {
                team_stats: { ...stats(15, 5, '.500', '5/10'), coverage_type: 'week', week: '6' }
            }),
            team(matchupOpponentKey, opponent, {
                team_stats: { ...stats(28, 4, '.500', '10/20'), coverage_type: 'week', week: '6' }
            })
        ]);
        const matchup = {
            week: options.malformedMatchup === 'wrong-week' ? '7' : '6',
            week_start: '2026-11-23',
            week_end: '2026-11-29',
            ...(options.indexedScoreboard ? { 0: { teams } } : { teams })
        };
        const matchups = items('matchup', options.absentMatchup ? [] : [matchup]);
        const scoreboard = options.indexedScoreboard ? { week: '6', 0: { matchups } } : { week: '6', matchups };
        fantasyContent = { league: league(leagueKey, { scoreboard }) };
    } else if (path.endsWith('/roster/players/stats')) {
        fantasyContent = path.startsWith(`team/${opponentKey}/`)
            ? { team: team(opponentKey, opponent, { roster: roster(otherPlayers) }) }
            : { team: team(ownedTeamKey, yourTeam, { roster: roster(rosterPlayers) }) };
    } else if (path.endsWith('/stat_categories')) {
        fantasyContent = { game: [[{ code: 'nba' }, { game_key: '461' }], { stat_categories: { stats: gameStats } }] };
    } else if (path.includes('/players;status=')) {
        let candidates = [options.conflictingAvailability ? freeAgent : waiver];
        if (path.includes('status=FA;')) {
            candidates = [freeAgent];
            if (options.sparsePlayerSamples) {
                candidates.push(player(32, 'Fixture No Games Free Agent', stats(0, 0, '-', '-', 0)));
            }
            if (options.missingEligibleSample) {
                candidates.push(player(33, 'Fixture Unknown Stats', stats(0, 0, '-', '-')));
            }
            if (options.paginated && path.includes('start=0;')) {
                candidates = Array.from({ length: 25 }, (_, index) =>
                    player(100 + index, `Fixture Deep Free Agent ${index}`, stats(20, 60, '.300', '30/100', 10))
                );
            }
        }
        fantasyContent = { league: league(leagueKey, { players: items('player', candidates) }) };
    }

    if (!fantasyContent) return Response.json({ error: 'Unknown fixture path' }, { status: 404 });
    return Response.json({ fantasy_content: fantasyContent });
}
