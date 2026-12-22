const leagueKeys = ['461.l.1200', '461.l.1201'];
const previousLeagueKeys = ['454.l.1202', '446.l.1203'];
const leagueSeasons = new Map([
    ['461', '2026'],
    ['454', '2025'],
    ['446', '2024']
]);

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

function averages(totals: ReturnType<typeof stats>, omitGames: boolean) {
    const games = Number(totals.stats.find(({ stat }) => stat.stat_id === 0)?.stat.value);
    const perGame = totals.stats.map(({ stat }) => {
        const { stat_id, value } = stat;
        if (!(games > 0)) return { stat };

        if (stat_id === 12 || stat_id === 19) return { stat: { stat_id, value: Number(value) / games } };
        if (stat_id === 9004003) {
            const volume = String(value)
                .split('/')
                .map((part) => Number(part) / games)
                .join('/');
            return { stat: { stat_id, value: volume } };
        }

        return { stat };
    });

    return {
        ...totals,
        coverage_type: 'average_season',
        stats: omitGames ? perGame.filter(({ stat }) => stat.stat_id !== 0) : perGame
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
    ] as const;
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
    previousSeasons?: boolean;
    singleCurrentLeague?: boolean;
    currentGameKey?: string;
    format?: string;
    moreCategories?: boolean;
    calendar?: { start_week?: string; current_week?: string; end_week?: string; is_finished?: boolean };
    peerStatus?: string;
    omitTeamCount?: boolean;
    officialShootingWin?: boolean;
    absentMatchup?: boolean;
    missingSeasonStats?: boolean;
    seasonCoverage?: string;
    reportedSeason?: string;
    malformedMatchup?: 'wrong-team' | 'duplicate-team' | 'wrong-week';
    additionalPair?:
        'rotating-bye' | 'same-week' | 'wrong-week' | 'wrong-stat-week' | 'duplicate-team' | 'stale-duplicate';
    populatePeerRosters?: boolean;
    staleOwnedPair?: 'dated' | 'undated';
    malformedUnrelatedPair?: boolean;
    omitAdditionalPairWeek?: boolean;
    paginated?: boolean;
    indexedRoster?: boolean;
    indexedScoreboard?: boolean;
    indexedTeamStats?: boolean;
    sparsePlayerSamples?: boolean;
    missingRosterSample?: boolean;
    missingEligibleSample?: boolean;
    conflictingAvailability?: boolean;
    rosterStatSource?: 'totals' | 'averages-without-volume' | 'wrong-period' | 'wrong-season';
    extraRosterPlayers?: boolean;
};

/** Build provider-shaped responses so the stub and route tests exercise the same normalization. */
export function yahooLeagueFixture(path: string, options: YahooFixtureOptions = {}) {
    const currentLeagueKeys = options.singleCurrentLeague ? leagueKeys.slice(0, 1) : leagueKeys;
    const ownedLeagueKeys = options.previousSeasons ? [...currentLeagueKeys, ...previousLeagueKeys] : currentLeagueKeys;
    const currentGameKey = options.currentGameKey ?? '461';

    // A bye changes the league size without adding another scoreboard pairing.
    const rotatingBye = options.additionalPair === 'rotating-bye';
    const pairedTeams = options.additionalPair ? 4 : 2;
    const teamCount = rotatingBye ? 5 : pairedTeams;

    const league = (leagueKey: string, ...subresources: object[]) => [
        [
            { league_key: leagueKey },
            {
                name:
                    ['Stub NBA League', 'Second Stub League', 'Last Season League', 'Older Season League'][
                        [...leagueKeys, ...previousLeagueKeys].indexOf(leagueKey)
                    ] ?? 'Stub League'
            },
            { start_week: '1', current_week: '6', ...options.calendar },
            ...(options.omitTeamCount ? [] : [{ num_teams: teamCount }]),
            { season: leagueSeasons.get(leagueKey.split('.')[0] ?? '') }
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
    const thirdTeamKey = `${leagueKey}.t.3`;
    const fourthTeamKey = `${leagueKey}.t.4`;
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
    const labPlayers = [freeAgent, waiver, player(32, 'Fixture No Games Free Agent', stats(0, 0, '-', '-', 0))];
    const preferTotals =
        options.rosterStatSource === 'totals' || options.rosterStatSource === 'averages-without-volume';
    const opponentGames = preferTotals ? 2 : 25;
    const opponentPlayers = [
        player(
            20,
            'Fixture Opponent Center',
            stats(
                25 * opponentGames,
                opponentGames,
                '.600',
                `${6 * opponentGames}/${10 * opponentGames}`,
                opponentGames
            ),
            { position: 'C', selected: 'C' }
        )
    ];
    const thirdRoster = options.populatePeerRosters
        ? [player(21, 'Fixture Third Guard', stats(220, 30, '.500', '50/100', 10))]
        : [];
    const fourthRoster = options.populatePeerRosters
        ? [player(22, 'Fixture Fourth Wing', stats(300, 15, '.400', '40/100', 10))]
        : [];
    if (options.extraRosterPlayers) {
        // Share a key across teams and add enough unique keys to require three stats batches.
        opponentPlayers.push(ownPlayers[0]!);
        opponentPlayers.push(
            ...Array.from({ length: 24 }, (_, index) =>
                player(200 + index, `Fixture Bench Player ${index}`, stats(250, 10, '.600', '60/100', 10))
            )
        );
    }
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
    if (path === 'game/nba') {
        fantasyContent = {
            game: [{ code: 'nba' }, { game_key: currentGameKey }, { season: leagueSeasons.get(currentGameKey) }]
        };
    } else if (path === `${signedInUser}/leagues` || path === `${signedInUser}/teams`) {
        const gameKeys = options.previousSeasons ? ['461', '454', '446'] : ['461'];
        const nba = gameKeys.map((gameKey) => {
            const keys = ownedLeagueKeys.filter((key) => key.startsWith(`${gameKey}.`));
            const children = path.endsWith('/leagues')
                ? {
                      leagues: items(
                          'league',
                          keys.map((key) => league(key))
                      )
                  }
                : {
                      teams: items(
                          'team',
                          keys.map((key) => team(`${key}.t.1`, yourTeam))
                      )
                  };
            return [[{ code: 'nba' }, { game_key: gameKey }], children];
        });
        // Another sport must never confer authority, even when it carries a matching key.
        const nfl = [
            [{ code: 'nfl' }, { game_key: '123' }],
            {
                leagues: items('league', [league('123.l.321')]),
                teams: items('team', [team('123.l.321.t.1', 'Football fixture')])
            }
        ];
        const games = items('game', options.empty ? [] : [...nba, nfl]);
        fantasyContent = { users: items('user', [[{ guid: 'fixture-only' }, { games }]]) };
    } else if (path.endsWith('/settings')) {
        fantasyContent = { league: league(leagueKey, { settings: [settings] }) };
    } else if (path.endsWith('/teams/roster')) {
        const teams = items('team', [
            team(ownedTeamKey, yourTeam, { roster: roster(rosterPlayers) }),
            team(opponentKey, opponent, { roster: roster(opponentPlayers) }),
            ...(options.additionalPair
                ? [
                      team(thirdTeamKey, 'Fixture Third Team', { roster: roster(thirdRoster) }),
                      team(fourthTeamKey, 'Fixture Fourth Team', { roster: roster(fourthRoster) })
                  ]
                : [])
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
            team(opponentKey, opponent, { team_stats: stats(150, 20, '.500', '50/100') }),
            ...(options.additionalPair
                ? [
                      team(thirdTeamKey, 'Fixture Third Team', { team_stats: stats(120, 25, '.420', '42/100') }),
                      team(fourthTeamKey, 'Fixture Fourth Team', { team_stats: stats(90, 30, '.410', '41/100') })
                  ]
                : [])
        ]);
        fantasyContent = { league: league(leagueKey, { teams }) };
    } else if (path.includes('/scoreboard')) {
        const requested = path.split(';week=')[1] ?? '6';
        const season = leagueSeasons.get(leagueKey.split('.')[0] ?? '');
        const shootingDecision = options.officialShootingWin ? { winner_team_key: ownedTeamKey } : { is_tied: '1' };
        let matchupOpponentKey = opponentKey;
        if (options.malformedMatchup === 'wrong-team') matchupOpponentKey = '461.l.9999.t.2';
        if (options.malformedMatchup === 'duplicate-team') matchupOpponentKey = ownedTeamKey;

        const ownedPairTeams = (week: string) =>
            items('team', [
                team(ownedTeamKey, yourTeam, {
                    team_stats: { ...stats(15, 5, '.500', '5/10'), coverage_type: 'week', season, week }
                }),
                team(matchupOpponentKey, opponent, {
                    team_stats: { ...stats(28, 4, '.500', '10/20'), coverage_type: 'week', season, week }
                })
            ]);
        const teams = ownedPairTeams(requested);
        const date = (day: number) =>
            new Date(Date.UTC(2026, 10, day + (Number(requested) - 6) * 7)).toISOString().slice(0, 10);
        const matchup = {
            week: options.malformedMatchup === 'wrong-week' ? '7' : requested,
            ...((path.includes(';week=') || options.calendar?.is_finished) && {
                status: 'postevent',
                winner_team_key: opponentKey,
                stat_winners: [{ stat_winner: { stat_id: 5, ...shootingDecision } }]
            }),
            week_start: date(23),
            week_end: date(29),
            ...(options.indexedScoreboard ? { 0: { teams } } : { teams })
        };
        const pairings: unknown[] = options.absentMatchup ? [] : [matchup];
        if (options.staleOwnedPair) {
            const staleTeams = ownedPairTeams('5');
            pairings.unshift({
                ...matchup,
                week: options.staleOwnedPair === 'dated' ? '5' : undefined,
                ...(options.indexedScoreboard ? { 0: { teams: staleTeams } } : { teams: staleTeams })
            });
        }
        if (options.malformedUnrelatedPair) pairings.unshift(null);

        if (options.additionalPair) {
            const pairWeek = options.additionalPair === 'wrong-week' ? '5' : requested;
            const duplicatesOpponent =
                options.additionalPair === 'duplicate-team' || options.additionalPair === 'stale-duplicate';
            // In a five-team schedule, Team 5 sits out Week 1 and replaces Team 3 in Week 2.
            const rotatingPeer = rotatingBye && requested === '2' ? leagueKey + '.t.5' : thirdTeamKey;
            const thirdKey = duplicatesOpponent ? opponentKey : rotatingPeer;
            const hasStaleStats =
                options.additionalPair === 'wrong-stat-week' || options.additionalPair === 'stale-duplicate';
            const thirdWeek = hasStaleStats ? '5' : pairWeek;
            const additionalTeams = items('team', [
                team(thirdKey, 'Fixture Third Team', {
                    team_stats: { ...stats(40, 2, '.600', '6/10'), coverage_type: 'week', season, week: thirdWeek }
                }),
                team(fourthTeamKey, 'Fixture Fourth Team', {
                    team_stats: { ...stats(15, 9, '.350', '7/20'), coverage_type: 'week', season, week: pairWeek }
                })
            ]);
            pairings.unshift({
                ...matchup,
                status: options.peerStatus ?? matchup.status,
                week: options.omitAdditionalPairWeek ? undefined : pairWeek,
                ...(options.indexedScoreboard ? { 0: { teams: additionalTeams } } : { teams: additionalTeams })
            });
        }
        const matchups = items('matchup', pairings);
        const scoreboard = options.indexedScoreboard
            ? { week: requested, 0: { matchups } }
            : { week: requested, matchups };
        fantasyContent = { league: league(leagueKey, { scoreboard }) };
    } else if (path.includes('/players;search=')) {
        const name = decodeURIComponent(path.split(';search=')[1]?.split(';')[0] ?? '').toLowerCase();
        const catalog = [...rosterPlayers, ...opponentPlayers, ...labPlayers];
        const players = catalog.flatMap((entry) => {
            const [metadata] = entry;
            if (!metadata[1].name.full.toLowerCase().includes(name)) return [];

            let ownership: string | undefined;
            if (rosterPlayers.includes(entry) || opponentPlayers.includes(entry)) ownership = 'team';
            if (entry === freeAgent) ownership = 'freeagents';

            return [ownership ? [...entry, { ownership: { ownership_type: ownership } }] : entry];
        });

        fantasyContent = { league: league(leagueKey, { players: items('player', players) }) };
    } else if (path.includes('players;player_keys=') && path.includes('/stats')) {
        const keys = new Set(path.split('players;player_keys=')[1]?.split('/')[0]?.split(','));
        const averageRequest = path.endsWith(';type=average_season');
        const matches = [...rosterPlayers, ...opponentPlayers, ...thirdRoster, ...fourthRoster, ...labPlayers].flatMap(
            ([metadata, , { player_stats: source }]) => {
                const [{ player_key: key }] = metadata;
                if (!keys.delete(key)) return [];

                let production = averageRequest ? averages(source, key === '461.p.10') : source;
                if (
                    options.rosterStatSource === 'wrong-period' ||
                    (averageRequest && options.rosterStatSource === 'totals')
                ) {
                    production = { ...production, coverage_type: 'date' };
                }
                if (options.rosterStatSource === 'wrong-season') production = { ...production, season: '2025' };
                if (averageRequest && options.rosterStatSource === 'averages-without-volume') {
                    production = {
                        ...production,
                        stats: production.stats.filter(({ stat }) => stat.stat_id !== 9004003)
                    };
                }

                return [[metadata, { 0: { player_stats: production } }]];
            }
        );
        const players = items('player', matches);
        fantasyContent = averageRequest ? { players } : { game: [[{ game_key: '461' }], { players }] };
    } else if (path.endsWith('/roster/players/stats')) {
        const teamKey = path.split('/')[1]!;
        let name = yourTeam;
        let players = rosterPlayers;
        if (teamKey !== ownedTeamKey) {
            name = teamKey === opponentKey ? opponent : 'Other Fixture Team';
            players = otherPlayers;
        }
        fantasyContent = { team: team(teamKey, name, { roster: roster(players) }) };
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
