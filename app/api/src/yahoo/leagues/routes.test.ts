import { yahooResponses } from '@draft-duck/core';
import assert from 'node:assert/strict';
import { createHash, randomBytes } from 'node:crypto';
import { test, type TestContext } from 'node:test';
import { setTimeout as delay } from 'node:timers/promises';
import type {
    YahooLabPlayerSample,
    YahooLabSearchPlayer,
    YahooLeague,
    YahooLeagueOption,
    YahooMatchup,
    YahooRecommendations,
    YahooRosterBuild,
    YahooSeason,
    YahooTeamLabSnapshot
} from '@draft-duck/core';
import { YahooTestStore } from '../../../test/yahoo-fixtures.ts';
import { yahooLeagueFixture, type YahooFixtureOptions } from '../../../test/yahoo-league-fixtures.ts';
import { buildApp } from '../../app.ts';
import { createYahooAuthService } from '../auth/service.ts';

const leagueKey = '461.l.1200';
const leaguePath = `/yahoo/leagues/${leagueKey}`;
const profile = {
    leagueSize: 12,
    draftRounds: 13,
    draftType: 'snake',
    enabledCats: ['pts', 'tov', 'fgPct']
};

async function fixture(
    t: TestContext,
    options: YahooFixtureOptions & {
        respond?: (path: string) => Response | undefined | Promise<Response | undefined>;
        addDropEnabled?: boolean;
    } = {}
) {
    const store = new YahooTestStore();
    const service = createYahooAuthService({
        store,
        encryptionKey: Buffer.alloc(32, 1),
        provider: {
            authorizationUrl() {
                return new URL('https://yahoo.example.test/consent');
            },
            async exchangeCode() {
                return {
                    accessToken: 'fixture-provider-token',
                    refreshToken: 'fixture-refresh-token',
                    accessExpiresAt: Date.now() + 3_600_000
                };
            },
            async refresh() {
                throw new Error('Unexpected fixture refresh');
            }
        }
    });

    // The real session boundary supplies only the encrypted session's Yahoo access token to the provider.
    const claim = randomBytes(32).toString('base64url');
    const claimHash = createHash('sha256').update(claim).digest('base64url');
    const { state, cookieSecret } = await service.start(claimHash);
    const callback = await service.callback({ state, code: 'fixture-code' }, cookieSecret);
    assert.ok('yahooTicket' in callback);
    const { bearer } = await service.redeem(callback.yahooTicket, claim);
    const headers = { authorization: `Bearer ${bearer}` };
    const requests: string[] = [];
    const app = await buildApp({
        clientOrigin: 'https://draft-duck.example.test',
        yahoo: { service },
        yahooAddDropEnabled: options.addDropEnabled ?? true,
        async yahooFetch(input, init) {
            const url = new URL(String(input));
            assert.equal(url.origin, 'https://fantasysports.yahooapis.com');
            assert.equal(url.searchParams.get('format'), 'json');
            assert.equal(new Headers(init?.headers).get('Authorization'), 'Bearer fixture-provider-token');
            assert.equal(init?.redirect, 'error');
            assert.ok(init?.signal);

            const path = url.pathname.replace('/fantasy/v2/', '');
            requests.push(path);
            return (await options.respond?.(path)) ?? yahooLeagueFixture(path, options);
        }
    });

    t.after(() => app.close());
    return { app, headers, requests, store };
}

test('reports disabled configuration separately from a missing session', async (t) => {
    const { app, requests, headers, store } = await fixture(t);
    const disabled = await buildApp({ clientOrigin: 'https://draft-duck.example.test' });
    t.after(() => disabled.close());

    const unavailable = await disabled.inject({ url: '/yahoo/leagues' });
    const signedOut = await app.inject({ url: '/yahoo/leagues' });
    store.advance(86_400_001);
    const expired = await app.inject({ url: '/yahoo/leagues', headers });

    assert.equal(unavailable.statusCode, 503);
    assert.equal(signedOut.statusCode, 401);
    assert.equal(expired.statusCode, 401);
    assert.equal(signedOut.headers['cache-control'], 'private, no-store');
    assert.equal(requests.length, 0);
});

test('keeps add/drop advice disabled without reading Yahoo availability', async (t) => {
    const { app, requests, headers } = await fixture(t, { addDropEnabled: false });
    const advice = await app.inject({
        method: 'POST',
        url: leaguePath + '/recommendations',
        headers,
        payload: { view: 'season', profile }
    });

    assert.equal(advice.statusCode, 404);
    assert.equal(advice.json().code, 'YAHOO_ADVICE_DISABLED');
    assert.equal(requests.length, 0);

    const details = await app.inject({ url: leaguePath, headers });
    assert.equal(details.json<YahooLeague>().addDropEnabled, false);
});

test('lists NBA leagues and resolves the owned team and complete current rosters', async (t) => {
    const { app, headers, requests } = await fixture(t);

    const list = await app.inject({ url: '/yahoo/leagues', headers });
    const details = await app.inject({ url: leaguePath, headers });

    assert.equal(list.statusCode, 200);
    const { leagues } = list.json<{ leagues: YahooLeagueOption[] }>();
    assert.deepEqual(leagues.map((league) => league.leagueKey).sort(), [leagueKey, '461.l.1201']);
    assert.equal(details.statusCode, 200);
    const league = details.json<YahooLeague>();
    assert.equal(league.userTeamKey, `${leagueKey}.t.1`);
    assert.deepEqual(
        league.teams.map((team) => team.players.length),
        [3, 1]
    );
    assert.deepEqual(
        league.teams[0]?.players.map((player) => player.canDrop),
        [true, false, false]
    );
    assert.deepEqual(
        league.categories.map((category) => [category.key, category.direction]),
        [
            ['pts', 'higher'],
            ['tov', 'lower'],
            ['fgPct', 'higher']
        ]
    );
    assert.deepEqual(
        league.rosterPositions.map((slot) => slot.position),
        ['SG', 'C', 'BN']
    );
    assert.match(requests[2] ?? '', /users;use_login=1.*\/teams$/);
});

test('marks current and previous league seasons using Yahoo’s current NBA game', async (t) => {
    const { app, headers, requests } = await fixture(t, { previousSeasons: true });
    const list = await app.inject({ url: '/yahoo/leagues', headers });

    assert.equal(list.statusCode, 200);
    const { leagues } = list.json<{ leagues: YahooLeagueOption[] }>();
    assert.deepEqual(
        leagues.map(({ season, isCurrentSeason }) => [season, isCurrentSeason]),
        [
            ['2026', true],
            ['2026', true],
            ['2025', false],
            ['2024', false]
        ]
    );
    assert.equal(requests.filter((path) => path === 'game/nba').length, 1);
});

test('leaves every league in previous seasons when the account has no current NBA league', async (t) => {
    const { app, headers } = await fixture(t, { previousSeasons: true, currentGameKey: '469' });
    const list = await app.inject({ url: '/yahoo/leagues', headers });

    assert.equal(list.statusCode, 200);
    const { leagues } = list.json<{ leagues: YahooLeagueOption[] }>();
    assert.equal(leagues.length, 4);
    assert.ok(leagues.every(({ isCurrentSeason }) => isCurrentSeason === false));
});

test('accepts Yahoo’s indexed roster players for league details and add/drop advice', async (t) => {
    const { app, headers } = await fixture(t, { indexedRoster: true });

    const details = await app.inject({ url: leaguePath, headers });
    const advice = await app.inject({
        method: 'POST',
        url: leaguePath + '/recommendations',
        headers,
        payload: { view: 'matchup', profile }
    });

    assert.equal(details.statusCode, 200, details.body);
    const { teams } = details.json<YahooLeague>();
    assert.deepEqual(
        teams.map((team) => team.players.length),
        [3, 1]
    );

    assert.equal(advice.statusCode, 200, advice.body);
    const { recommendations } = advice.json<YahooRecommendations>();
    assert.ok(recommendations.length > 0);
    assert.ok(recommendations.every(({ drop }) => drop.name === 'Fixture Guard'));
});

test('checks account ownership before every league-specific provider read', async (t) => {
    const { app, headers, requests } = await fixture(t);
    const foreign = '/yahoo/leagues/123.l.321';

    for (const suffix of ['', '/season', '/matchup', '/roster-build']) {
        assert.equal((await app.inject({ url: foreign + suffix, headers })).statusCode, 403);
    }
    const recommendations = await app.inject({
        method: 'POST',
        url: foreign + '/recommendations',
        headers,
        payload: { view: 'season', profile }
    });
    const invalid = await app.inject({ url: '/yahoo/leagues/not-a-key/season', headers });

    assert.equal(recommendations.statusCode, 403);
    assert.equal(invalid.statusCode, 400);
    assert.equal(requests.length, 5);
    assert.ok(requests.every((path) => path.startsWith('users;use_login=1/games;game_codes=nba/teams')));
});

test('offers a private Lab snapshot of the manager and league peers using the selected stat source', async (t) => {
    const { app, headers } = await fixture(t, { rosterStatSource: 'totals', sparsePlayerSamples: true });
    const lab = await app.inject({ url: leaguePath + '/team-lab', headers });
    const build = await app.inject({ url: leaguePath + '/roster-build', headers });
    const snapshot = lab.json<YahooTeamLabSnapshot>();

    assert.equal(lab.statusCode, 200, lab.body);
    assert.equal(lab.headers['cache-control'], 'private, no-store');
    assert.equal(snapshot.source, 'season');
    assert.equal(snapshot.season, '2026');
    assert.deepEqual(snapshot.actual, build.json());
    assert.equal(snapshot.roster.find(({ position }) => position === 'BN')?.included, true);
    assert.equal(snapshot.roster.find(({ position }) => position === 'IL')?.included, false);
    assert.equal(snapshot.roster.find(({ playerKey }) => playerKey === '461.p.14')?.sample.status, 'no-games');
});

test('searches Yahoo by encoded name and returns rostered and available identities', async (t) => {
    const { app, headers, requests } = await fixture(t);
    const search = (name: string) =>
        app.inject({ method: 'POST', url: leaguePath + '/player-search', headers, payload: { name } });

    const matches = await search('  Fixture  ');
    assert.equal(matches.statusCode, 200, matches.body);
    assert.equal(matches.headers['cache-control'], 'private, no-store');

    const { players } = matches.json<{ players: YahooLabSearchPlayer[] }>();
    assert.equal(players.find(({ playerKey }) => playerKey === '461.p.20')?.ownership, 'rostered');
    assert.equal(players.find(({ playerKey }) => playerKey === '461.p.30')?.ownership, 'free-agent');
    assert.equal(players.find(({ playerKey }) => playerKey === '461.p.31')?.ownership, 'waiver');
    assert.ok(requests.includes('league/461.l.1200/players;search=Fixture;count=20;out=ownership'));
    assert.ok(requests.every((path) => !path.includes('player_keys=')));

    const empty = await search('é;/? #');
    assert.deepEqual(empty.json(), { players: [] });
    assert.ok(requests.includes('league/461.l.1200/players;search=%C3%A9%3B%2F%3F%20%23;count=20;out=ownership'));
    assert.equal((await search(' x ')).statusCode, 400);
});

test('reads a replacement on the snapshot basis and rejects cross-game or stale requests', async (t) => {
    const { app, headers, requests } = await fixture(t, { rosterStatSource: 'totals' });
    const send = (playerKey: string, season = '2026', source = 'season') =>
        app.inject({
            method: 'POST',
            url: leaguePath + '/player-stats',
            headers,
            payload: { playerKey, season, source }
        });

    const sample = (await send('461.p.30')).json<YahooLabPlayerSample>();
    assert.deepEqual(sample, {
        status: 'ready',
        production: {
            values: { '12': 28, '19': 1, '5': 0.6 },
            shooting: { fgPct: { made: 6, attempted: 10 } }
        }
    });
    assert.deepEqual((await send('461.p.32')).json(), { status: 'no-games' });
    assert.deepEqual((await send('461.p.30', '2026', 'average_season')).json(), { status: 'missing' });
    assert.equal((await send('454.p.30')).statusCode, 400);
    assert.equal((await send('461.p.30', '2025')).statusCode, 400);
    assert.ok(requests.includes('game/461/players;player_keys=461.p.30/stats'));
    assert.ok(requests.every((path) => !path.includes('/teams/roster') && !path.includes('454.p.')));
});

test('requires league membership for each Team Lab read', async (t) => {
    const { app, headers, requests } = await fixture(t);
    const foreign = '/yahoo/leagues/123.l.321';
    assert.equal((await app.inject({ url: foreign + '/team-lab', headers })).statusCode, 403);

    for (const [endpoint, payload] of [
        ['player-search', { name: 'Fixture' }],
        ['player-stats', { playerKey: '123.p.30', season: '2026', source: 'season' }]
    ] as const) {
        assert.equal(
            (await app.inject({ method: 'POST', url: foreign + '/' + endpoint, headers, payload })).statusCode,
            403
        );
        assert.equal((await app.inject({ method: 'POST', url: leaguePath + '/' + endpoint, payload })).statusCode, 401);
    }

    assert.equal(requests.length, 3);
    assert.ok(requests.every((path) => path.startsWith('users;use_login=1/games;game_codes=nba/teams')));
});

test('reports a throttled replacement read as retryable without switching the scoring source', async (t) => {
    let throttled = true;
    const { app, headers, requests } = await fixture(t, {
        respond(path) {
            if (throttled && path.includes('players;player_keys=461.p.30')) {
                return new Response(null, { status: 429, headers: { 'Retry-After': '120' } });
            }
        }
    });
    const read = () =>
        app.inject({
            method: 'POST',
            url: leaguePath + '/player-stats',
            headers,
            payload: { playerKey: '461.p.30', season: '2026', source: 'average_season' }
        });

    const failure = await read();
    assert.equal(failure.statusCode, 503);
    assert.equal(failure.json().code, 'YAHOO_UNAVAILABLE');

    throttled = false;
    const restored = await read();
    assert.equal(restored.statusCode, 200);
    assert.equal(restored.json<YahooLabPlayerSample>().status, 'ready');
    assert.deepEqual(
        requests.filter((path) => path.includes('player_keys=')),
        [
            'players;player_keys=461.p.30/stats;type=average_season',
            'players;player_keys=461.p.30/stats;type=average_season'
        ]
    );
});

test('compares current league rosters using sampled Yahoo rates and shooting volume', async (t) => {
    const { app, headers, requests } = await fixture(t, { indexedRoster: true, sparsePlayerSamples: true });
    const response = await app.inject({ url: leaguePath + '/roster-build', headers });

    assert.equal(response.statusCode, 200, response.body);
    assert.equal(response.headers['cache-control'], 'private, no-store');
    assert.deepEqual(response.json<YahooRosterBuild>(), {
        strengths: { '12': 0, '19': 0, '5': 0 },
        coverage: 'complete',
        teams: [
            {
                teamKey: `${leagueKey}.t.1`,
                name: 'Your Fixture Team',
                partial: false,
                values: { '12': 20, '19': 2, '5': 18.6 / 34 }
            },
            {
                teamKey: `${leagueKey}.t.2`,
                name: 'Fixture Opponent',
                partial: false,
                values: { '12': 25, '19': 1, '5': 0.6 }
            }
        ],
        ranks: ['12', '19', '5'].flatMap((categoryId) => [
            { categoryId, teamKey: `${leagueKey}.t.2`, rank: 1 },
            { categoryId, teamKey: `${leagueKey}.t.1`, rank: 2 }
        ])
    });

    assert.deepEqual(
        requests.filter((path) => path.includes('/roster')),
        [`league/${leagueKey}/teams/roster`]
    );
    assert.deepEqual(
        requests.filter((path) => path.includes('player_keys=')),
        ['players;player_keys=461.p.10,461.p.11,461.p.12,461.p.14,461.p.20/stats;type=average_season']
    );
    assert.ok(requests.every((path) => !path.includes('players;status=')));
});

for (const rosterStatSource of ['totals', 'averages-without-volume'] as const) {
    test(`uses season totals when Yahoo averages are unusable (${rosterStatSource})`, async (t) => {
        const { app, headers, requests } = await fixture(t, { rosterStatSource });
        const response = await app.inject({ url: leaguePath + '/roster-build', headers });

        assert.equal(response.statusCode, 200, response.body);
        const { strengths, coverage } = response.json<YahooRosterBuild>();
        assert.deepEqual(strengths, { '12': 0, '19': 0, '5': 0 });
        assert.equal(coverage, 'complete');

        assert.deepEqual(
            requests.filter((path) => path.includes('player_keys=')),
            [
                'players;player_keys=461.p.10,461.p.11,461.p.12,461.p.20/stats;type=average_season',
                'game/461/players;player_keys=461.p.10,461.p.11,461.p.12,461.p.20/stats'
            ]
        );
    });
}

for (const rosterStatSource of ['wrong-period', 'wrong-season'] as const) {
    test(`leaves only the chart unavailable for mismatched Yahoo periods (${rosterStatSource})`, async (t) => {
        const { app, headers } = await fixture(t, { rosterStatSource });
        const chart = await app.inject({ url: leaguePath + '/roster-build', headers });
        const details = await app.inject({ url: leaguePath, headers });

        assert.equal(chart.statusCode, 200, chart.body);
        const { strengths, coverage, ranks, teams } = chart.json<YahooRosterBuild>();
        assert.deepEqual(strengths, { '12': null, '19': null, '5': null });
        assert.equal(coverage, 'unavailable');
        assert.deepEqual(ranks, []);
        assert.equal(teams.length, 2);
        assert.ok(
            teams.every(({ partial, values }) => partial && Object.values(values).every((value) => value === null))
        );

        assert.equal(details.statusCode, 200, details.body);
        assert.equal(details.json<YahooLeague>().teams.length, 2);
    });
}

test('keeps measured average categories when the totals fallback has no samples', async (t) => {
    const { app, headers } = await fixture(t, {
        rosterStatSource: 'averages-without-volume',
        respond(path) {
            if (!path.startsWith('game/461/players;player_keys=')) return;
            return Response.json({ fantasy_content: { game: { players: { count: 0 } } } });
        }
    });
    const response = await app.inject({ url: leaguePath + '/roster-build', headers });

    assert.equal(response.statusCode, 200, response.body);
    const { strengths, coverage, ranks } = response.json<YahooRosterBuild>();
    assert.deepEqual(strengths, { '12': 0, '19': 0, '5': null });
    assert.equal(coverage, 'partial');
    assert.deepEqual([...new Set(ranks.map(({ categoryId }) => categoryId))], ['12', '19']);
});

test('retains earlier roster samples when another batch is throttled beyond the request deadline', async (t) => {
    const { app, headers, requests } = await fixture(t, {
        extraRosterPlayers: true,
        async respond(path) {
            if (path.startsWith('players;player_keys=461.p.206,')) return new Response(null, { status: 503 });
            if (!path.startsWith('players;player_keys=461.p.216,')) return;

            // This throttled response arrives while its sibling batch is waiting to retry.
            await delay(25);
            return new Response(null, { status: 429, headers: { 'Retry-After': '120' } });
        }
    });
    const response = await app.inject({ url: leaguePath + '/roster-build', headers });

    assert.equal(response.statusCode, 200, response.body);
    const { coverage, strengths, teams } = response.json<YahooRosterBuild>();
    assert.equal(coverage, 'partial');
    assert.notEqual(strengths['12'], null);
    assert.deepEqual(
        teams.map(({ partial }) => partial),
        [false, true]
    );

    const batches = requests.filter((path) => path.includes('player_keys='));
    const keys = batches.flatMap((path) => path.split('player_keys=')[1]!.split('/')[0]!.split(','));
    assert.equal(batches.length, 3);
    assert.equal(keys.length, 28);
    assert.equal(new Set(keys).size, keys.length);
});

test('retries a transient Yahoo stats response within the chart deadline', async (t) => {
    let attempts = 0;
    const { app, headers } = await fixture(t, {
        respond(path) {
            if (path.endsWith('stats;type=average_season') && ++attempts === 1)
                return new Response(null, { status: 503 });
        }
    });
    const response = await app.inject({ url: leaguePath + '/roster-build', headers });

    assert.equal(response.statusCode, 200, response.body);
    assert.equal(response.json<YahooRosterBuild>().coverage, 'complete');
    assert.equal(attempts, 2);
});

test('keeps comparable roster percentiles when a player sample is missing', async (t) => {
    const { app, headers } = await fixture(t, { missingRosterSample: true });
    const response = await app.inject({ url: leaguePath + '/roster-build', headers });

    assert.equal(response.statusCode, 200, response.body);
    const { strengths, coverage, teams } = response.json<YahooRosterBuild>();
    assert.deepEqual(strengths, { '12': 0, '19': 0, '5': 0 });
    assert.equal(coverage, 'partial');
    assert.deepEqual(
        teams.map(({ partial }) => partial),
        [true, false]
    );
});

for (const format of ['head', 'headone']) {
    test(`keeps credited values and compares turnovers and percentage ties in ${format} leagues`, async (t) => {
        const { app, headers } = await fixture(t, { format });
        const seasonResponse = await app.inject({ url: leaguePath + '/season', headers });
        const matchupResponse = await app.inject({ url: leaguePath + '/matchup', headers });

        assert.equal(seasonResponse.statusCode, 200);
        assert.equal(matchupResponse.statusCode, 200);

        const season = seasonResponse.json<YahooSeason>();
        const matchup = matchupResponse.json<YahooMatchup>();

        assert.equal(season.coverage, 'complete');
        assert.equal(season.teams[0]?.values['5'], 0.45);
        assert.deepEqual(season.teams[0]?.shooting?.fgPct, { made: 45, attempted: 100 });
        assert.equal(
            season.ranks.find((entry) => entry.categoryId === '19' && entry.teamKey === `${leagueKey}.t.1`)?.rank,
            2
        );

        assert.equal(matchup.coverage, 'complete');
        assert.equal(matchup.week, 6);
        assert.deepEqual(matchup.results, [
            { categoryId: '12', outcome: 'behind' },
            { categoryId: '19', outcome: 'behind' },
            { categoryId: '5', outcome: 'tied' }
        ]);
    });
}

test('makes absent season or matchup coverage explicit', async (t) => {
    const { app, headers } = await fixture(t, { absentMatchup: true, missingSeasonStats: true });
    const season = (await app.inject({ url: leaguePath + '/season', headers })).json<YahooSeason>();
    const matchup = (await app.inject({ url: leaguePath + '/matchup', headers })).json<YahooMatchup>();

    assert.equal(season.coverage, 'partial');
    assert.equal(season.teams[0]?.values['12'], null);
    assert.equal(
        season.ranks.some((entry) => entry.teamKey === `${leagueKey}.t.1`),
        false
    );
    assert.equal(matchup.coverage, 'unavailable');
    assert.deepEqual(matchup.teams, []);
});

test('recognizes NBA aliases and sets a mismatched season or split to unavailable for that team', async (t) => {
    for (const scope of [
        { seasonCoverage: 'week' },
        { reportedSeason: '2025' },
        { seasonCoverage: 'week', indexedTeamStats: true }
    ]) {
        const { app, headers } = await fixture(t, { ...scope, moreCategories: true });
        const response = await app.inject({ url: leaguePath + '/season', headers });

        assert.equal(response.statusCode, 200);
        const season = response.json<YahooSeason>();
        assert.equal(season.coverage, 'partial');
        assert.equal(season.teams[0]?.values['12'], null);
        assert.equal(season.teams[1]?.values['12'], 150);
        assert.equal(season.categories.find((category) => category.label === '3PTM')?.key, 'fg3');
        assert.equal(season.categories.find((category) => category.label === 'ST')?.key, 'stl');
    }
});

test('reads credited matchup results from Yahoo’s indexed scoreboard', async (t) => {
    const { app, headers } = await fixture(t, { indexedScoreboard: true });

    const response = await app.inject({ url: leaguePath + '/matchup', headers });

    assert.equal(response.statusCode, 200);
    const matchup = response.json<YahooMatchup>();
    assert.equal(matchup.coverage, 'complete');
    assert.equal(matchup.week, 6);
    assert.equal(matchup.teams[0]?.values['12'], 15);
    assert.equal(matchup.teams[1]?.values['12'], 28);
});

test('ranks all teams for the same scoring week with one Yahoo scoreboard read', async (t) => {
    const { app, headers, requests } = await fixture(t, { additionalPair: 'same-week', indexedScoreboard: true });
    const response = await app.inject({ url: leaguePath + '/matchup', headers });

    assert.equal(response.statusCode, 200);
    const matchup = response.json<YahooMatchup>();
    assert.equal(matchup.week, 6);
    assert.equal(matchup.teams.length, 2);
    assert.equal(requests.filter((path) => path.endsWith('/scoreboard')).length, 1);

    const weekly = matchup.weeklyRanks;
    assert.ok(weekly);
    assert.equal(weekly.coverage, 'complete');
    assert.equal(weekly.teams.length, 4);
    assert.deepEqual(
        weekly.ranks.filter(({ categoryId }) => categoryId === '12').map(({ rank }) => rank),
        [1, 2, 3, 3]
    );
    assert.equal(
        weekly.ranks.find(({ categoryId, rank }) => categoryId === '19' && rank === 1)?.teamKey,
        `${leagueKey}.t.3`
    );
    assert.equal(
        weekly.ranks.find(({ categoryId, rank }) => categoryId === '5' && rank === 1)?.teamKey,
        `${leagueKey}.t.3`
    );
});

test('keeps current head-to-head results when other weekly totals are incomplete', async (t) => {
    for (const [additionalPair, unavailableTeamKey] of [
        ['wrong-week', `${leagueKey}.t.3`],
        ['wrong-stat-week', `${leagueKey}.t.3`],
        ['duplicate-team', `${leagueKey}.t.2`]
    ] as const) {
        const { app, headers } = await fixture(t, { additionalPair });
        const response = await app.inject({ url: leaguePath + '/matchup', headers });

        assert.equal(response.statusCode, 200);
        const matchup = response.json<YahooMatchup>();
        assert.equal(matchup.coverage, 'complete');
        assert.equal(matchup.results.find(({ categoryId }) => categoryId === '5')?.outcome, 'tied');

        const weekly = matchup.weeklyRanks;
        assert.ok(weekly);
        assert.equal(weekly.coverage, 'partial');
        assert.ok(weekly.ranks.some(({ teamKey }) => teamKey === `${leagueKey}.t.1`));
        assert.ok(weekly.ranks.every(({ teamKey }) => teamKey !== unavailableTeamKey));
    }
});

test('returns available weekly ranks when the manager has no pairing', async (t) => {
    const { app, headers } = await fixture(t, {
        absentMatchup: true,
        additionalPair: 'same-week',
        staleOwnedPair: 'dated',
        omitAdditionalPairWeek: true
    });
    const response = await app.inject({ url: leaguePath + '/matchup', headers });

    assert.equal(response.statusCode, 200);
    const matchup = response.json<YahooMatchup>();
    assert.equal(matchup.coverage, 'unavailable');
    assert.equal(matchup.week, 6);
    assert.equal(matchup.weeklyRanks?.coverage, 'partial');
    assert.deepEqual(
        matchup.weeklyRanks?.teams.map(({ teamKey }) => teamKey),
        [`${leagueKey}.t.3`, `${leagueKey}.t.4`]
    );
});

test('keeps valid matchup data and advice when Yahoo also returns stale or malformed pairings', async (t) => {
    const { app, headers } = await fixture(t, {
        additionalPair: 'same-week',
        staleOwnedPair: 'undated',
        malformedUnrelatedPair: true
    });
    const response = await app.inject({ url: leaguePath + '/matchup', headers });

    assert.equal(response.statusCode, 200);
    const matchup = response.json<YahooMatchup>();
    assert.equal(matchup.coverage, 'complete');
    assert.equal(matchup.weeklyRanks?.teams.length, 4);
    assert.equal(matchup.weeklyRanks?.coverage, 'partial');

    const advice = await app.inject({
        method: 'POST',
        url: leaguePath + '/recommendations',
        payload: { view: 'matchup', profile },
        headers
    });
    assert.equal(advice.statusCode, 200);
    assert.ok(advice.json<YahooRecommendations>().recommendations.length > 0);
});

test('ignores a duplicate team row with stale stats and retains the credited weekly result', async (t) => {
    const { app, headers } = await fixture(t, { additionalPair: 'stale-duplicate' });
    const response = await app.inject({ url: leaguePath + '/matchup', headers });

    assert.equal(response.statusCode, 200);
    const { weeklyRanks } = response.json<YahooMatchup>();
    assert.equal(weeklyRanks?.coverage, 'partial');
    const opponentKey = `${leagueKey}.t.2`;
    assert.equal(weeklyRanks?.teams.find(({ teamKey }) => teamKey === opponentKey)?.values['12'], 28);
    assert.ok(
        weeklyRanks?.ranks.some(
            ({ categoryId, teamKey, rank }) => categoryId === '12' && teamKey === opponentKey && rank === 1
        )
    );
});

test('rejects matchups whose teams or week contradict the league and scoreboard', async (t) => {
    const malformed = ['wrong-team', 'duplicate-team', 'wrong-week'] as const;
    for (const malformedMatchup of malformed) {
        const { app, headers } = await fixture(t, { malformedMatchup });
        const response = await app.inject({ url: leaguePath + '/matchup', headers });

        assert.equal(response.statusCode, 502);
        assert.equal(response.json().code, 'YAHOO_UPSTREAM');
    }
});

test('separates unsupported scoring from throttling, provider grant expiry, and malformed responses', async (t) => {
    const unsupported = await fixture(t, { format: 'roto' });
    let providerStatus = 429;
    const provider = await fixture(t, {
        respond(path) {
            if (path.endsWith('/leagues'))
                return Response.json({ privateProviderBody: true }, { status: providerStatus });
            return undefined;
        }
    });
    const league = await unsupported.app.inject({ url: leaguePath, headers: unsupported.headers });
    const throttled = await provider.app.inject({ url: '/yahoo/leagues', headers: provider.headers });
    providerStatus = 401;
    const expired = await provider.app.inject({ url: '/yahoo/leagues', headers: provider.headers });
    providerStatus = 200;
    const malformed = await provider.app.inject({ url: '/yahoo/leagues', headers: provider.headers });

    assert.equal(league.statusCode, 422);
    assert.equal(league.json().code, 'YAHOO_FORMAT');
    assert.equal(throttled.statusCode, 503);
    assert.equal(expired.statusCode, 401);
    assert.equal(malformed.statusCode, 502);
    assert.ok([throttled, expired, malformed].every((response) => !response.body.includes('privateProviderBody')));
});

test('uses paged free agents and waivers with current-season per-game production and eligible drops', async (t) => {
    const { app, headers, requests } = await fixture(t, { paginated: true });
    const response = await app.inject({
        method: 'POST',
        url: leaguePath + '/recommendations',
        headers,
        payload: { view: 'matchup', profile }
    });

    assert.equal(response.statusCode, 200, response.body);
    const result = response.json<YahooRecommendations>();
    assert.ok(requests.some((path) => path.includes('status=FA;start=25;')));
    assert.ok(requests.some((path) => path.includes('status=W;start=0;')));
    assert.ok(result.recommendations.every((entry) => entry.drop.name === 'Fixture Guard'));

    const freeAgent = result.recommendations.find((entry) => entry.pickup.availability === 'free-agent');
    const waiver = result.recommendations.find((entry) => entry.pickup.availability === 'waiver');
    assert.ok(freeAgent && waiver);
    assert.equal(freeAgent.pickup.values['12'], 28);
    assert.deepEqual(freeAgent.pickup.shooting.fgPct, { made: 6, attempted: 10 });
    assert.equal(waiver.pickup.waiverDate, '2026-11-30');
    assert.ok(waiver.improvements.some((category) => category.categoryId === '19'));
});

test('ignores known zero-game and reserve samples when assessing advice coverage', async (t) => {
    const { app, headers } = await fixture(t, { sparsePlayerSamples: true });

    for (const view of ['season', 'matchup']) {
        const response = await app.inject({
            method: 'POST',
            url: leaguePath + '/recommendations',
            headers,
            payload: { view, profile }
        });

        assert.equal(response.statusCode, 200, response.body);
        const result = response.json<YahooRecommendations>();
        assert.equal(result.coverage, 'complete');
        assert.equal(result.coverageReasons, undefined);
        assert.ok(result.recommendations.length > 0);
        assert.ok(
            result.recommendations.every(
                ({ pickup, drop }) => !pickup.name.includes('No Games') && drop.name === 'Fixture Guard'
            )
        );
    }
});

test('reports missing eligible stats and conflicting availability separately', async (t) => {
    const stats = await fixture(t, { missingEligibleSample: true });
    const availability = await fixture(t, { conflictingAvailability: true });

    for (const { setup, reason } of [
        { setup: stats, reason: 'player-stats' },
        { setup: availability, reason: 'availability' }
    ]) {
        const response = await setup.app.inject({
            method: 'POST',
            url: leaguePath + '/recommendations',
            headers: setup.headers,
            payload: { view: 'matchup', profile }
        });

        assert.equal(response.statusCode, 200, response.body);
        const result = response.json<YahooRecommendations>();
        assert.equal(result.coverage, 'partial');
        assert.deepEqual(result.coverageReasons, [reason]);
        assert.equal(result.recommendations.length > 0, reason === 'player-stats');
        if (reason === 'availability') assert.equal(result.emptyReason, 'no-pickups');
    }
});

test('retains verified swaps when one Yahoo availability scan is throttled', async (t) => {
    let failingPools: 'waivers' | 'all' = 'waivers';
    let upstreamStatus = 429;
    const { app, headers } = await fixture(t, {
        respond(path) {
            const isWaivers = path.includes('players;status=W;');
            const isFreeAgents = path.includes('players;status=FA;');
            if (isWaivers || (isFreeAgents && failingPools === 'all')) {
                return Response.json({}, { status: upstreamStatus });
            }
        }
    });
    const request = {
        method: 'POST' as const,
        url: leaguePath + '/recommendations',
        headers,
        payload: { view: 'matchup', profile }
    };

    const partial = await app.inject(request);

    assert.equal(partial.statusCode, 200, partial.body);
    const result = partial.json<YahooRecommendations>();
    assert.equal(result.coverage, 'partial');
    assert.deepEqual(result.coverageReasons, ['availability']);
    assert.equal(result.recommendations[0]?.pickup.availability, 'free-agent');

    failingPools = 'all';
    assert.equal((await app.inject(request)).statusCode, 503);

    failingPools = 'waivers';
    upstreamStatus = 401;
    assert.equal((await app.inject(request)).statusCode, 401);
});

test('requires a valid profile and skips availability reads without credited data', async (t) => {
    const { app, headers, requests } = await fixture(t, { absentMatchup: true });
    const url = leaguePath + '/recommendations';
    const invalid = await app.inject({ method: 'POST', url, headers, payload: { view: 'matchup', profile: {} } });
    const oversized = await app.inject({
        method: 'POST',
        url,
        headers,
        payload: { view: 'matchup', profile, padding: 'x'.repeat(16_384) }
    });
    assert.equal(requests.length, 0);

    const missing = await app.inject({ method: 'POST', url, headers, payload: { view: 'matchup', profile } });

    assert.equal(invalid.statusCode, 400);
    assert.equal(oversized.statusCode, 413);
    assert.deepEqual(missing.json(), { recommendations: [], coverage: 'unavailable' });
    assert.ok(requests.every((path) => !path.includes('/players')));
});

test('returns a build or target explanation before any player reads', async (t) => {
    const { app, headers, requests } = await fixture(t, {
        respond(path) {
            if (path.includes('/players')) return Response.json({}, { status: 429 });
        }
    });

    for (const { enabledCats, emptyReason } of [
        { enabledCats: ['ast'], emptyReason: 'no-weighted-categories' },
        { enabledCats: ['fgPct'], emptyReason: 'no-targets' }
    ]) {
        const response = await app.inject({
            method: 'POST',
            url: leaguePath + '/recommendations',
            headers,
            payload: { view: 'matchup', profile: { ...profile, enabledCats } }
        });

        assert.equal(response.statusCode, 200, response.body);
        assert.deepEqual(response.json(), { recommendations: [], coverage: 'complete', emptyReason });
    }

    assert.ok(requests.some((path) => path.endsWith('/scoreboard')));
    assert.ok(requests.every((path) => !path.includes('/players') && !path.endsWith('/stat_categories')));
});

test('league responses satisfy the contracts consumed by Team', async (t) => {
    const { app, headers } = await fixture(t);
    const get = async (suffix: string) => (await app.inject({ url: leaguePath + suffix, headers })).json();
    const post = async (suffix: string, payload: Record<string, unknown>) =>
        (await app.inject({ method: 'POST', url: leaguePath + suffix, headers, payload })).json();

    const list = await app.inject({ url: '/yahoo/leagues', headers });
    yahooResponses.leagues.parse(list.json());
    yahooResponses.details.parse(await get(''));
    yahooResponses.season.parse(await get('/season'));
    yahooResponses.matchup.parse(await get('/matchup'));

    const snapshot = yahooResponses.snapshot.parse(await get('/team-lab'));
    yahooResponses.search.parse(await post('/player-search', { name: 'Fixture' }));
    yahooResponses.stats.parse(
        await post('/player-stats', { playerKey: '461.p.30', season: snapshot.season, source: snapshot.source })
    );
    yahooResponses.advice.parse(await post('/recommendations', { view: 'season', profile }));
});

test('limits cumulative results and opponent series to the selected period', async (t) => {
    const { app, headers, requests } = await fixture(t);
    const get = (path: string) => app.inject({ url: leaguePath + path, headers });

    const first = await get('/series?week=1');
    assert.deepEqual(first.json().meetings, { wins: 0, losses: 0, ties: 0 });

    const historical = await get('/matchup?week=3');
    assert.equal(historical.json().week, 3);

    const series = await get('/series?week=3');
    assert.deepEqual(series.json().meetings, { wins: 0, losses: 2, ties: 0 });
    assert.deepEqual(series.json().categories, { wins: 0, losses: 4, ties: 2 });

    const response = await get('/season?week=3');
    const totals = yahooResponses.season.parse(response.json());
    const points = totals.categories.find((category) => category.key === 'pts')!;
    assert.equal(totals.teams[0]?.values[points.id], 45);

    // All three endpoints share completed weeks after authorization.
    assert.equal(requests.filter((path) => path.includes('/scoreboard;week=')).length, 3);

    for (const query of ['0', '-1', '6', '7', '2.5', '1&week=3']) {
        assert.equal((await get('/season?week=' + query)).statusCode, 400);
    }
});

test('rejects a scoreboard for a different week', async (t) => {
    const { app, headers } = await fixture(t, {
        respond: (path) => (path.includes('scoreboard;week=') ? yahooLeagueFixture(path.split(';')[0]!) : undefined)
    });

    const result = await app.inject({ url: leaguePath + '/matchup?week=2', headers });

    assert.equal(result.statusCode, 502);
});

test('offers the final week of a finished league and excludes it from its own series', async (t) => {
    const { app, headers } = await fixture(t, {
        calendar: { start_week: '4', end_week: '6', is_finished: true },
        officialShootingWin: true
    });
    const get = (path: string) => app.inject({ url: leaguePath + path, headers });

    assert.deepEqual((await get('')).json().weeks, [4, 5, 6]);
    assert.equal((await get('/season?week=6')).json().teams[0].values['12'], 45);

    // Both entry points must honor the same ruling on equal displayed percentages.
    const final = yahooResponses.matchup.parse((await get('/matchup')).json());
    const historical = yahooResponses.matchup.parse((await get('/matchup?week=6')).json());

    assert.deepEqual(final.results, historical.results);
    assert.ok(final.results.some((row) => row.categoryId === '5' && row.outcome === 'ahead'));

    const current = await get('/series');
    const selected = await get('/series?week=6');

    assert.equal(current.json().meetings.losses, 2);
    assert.equal(current.json().categories.wins, 2);
    assert.deepEqual(current.json(), selected.json());
});

test('requires a verified opening week before displaying an empty live series', async (t) => {
    // The live fixture scoreboard always reports Week 6.
    const opening = await fixture(t, { calendar: { start_week: '6' } });
    const response = await opening.app.inject({ url: leaguePath + '/series', headers: opening.headers });

    assert.deepEqual(response.json().meetings, { wins: 0, losses: 0, ties: 0 });

    for (const calendar of [
        { current_week: '1' },
        { end_week: 'bad' },
        { end_week: '4' },
        { start_week: '4', end_week: '3' }
    ]) {
        const { app, headers } = await fixture(t, { calendar });
        const result = await app.inject({ url: leaguePath + '/series', headers });

        assert.equal(result.statusCode, 200);
        assert.equal(result.json(), null);
    }
});

test('omits unfinished peer results from history while allowing live scoring', async (t) => {
    for (const options of [{ peerStatus: 'preevent' }, { peerStatus: 'midevent', omitTeamCount: true }]) {
        const { app, headers } = await fixture(t, { additionalPair: 'same-week', ...options });
        const get = (path: string) => app.inject({ url: leaguePath + path, headers });

        const weekly = (await get('/matchup?week=1')).json();
        const season = (await get('/season?week=1')).json();

        // Only the manager’s completed pairing contributes to the historical rankings.
        assert.equal(weekly.hasBye, false);
        assert.equal(weekly.weeklyRanks.coverage, 'partial');
        assert.equal(season.coverage, 'partial');
        assert.deepEqual(
            season.teams.map((row: { teamKey: string }) => row.teamKey),
            weekly.teams.map((row: { teamKey: string }) => row.teamKey)
        );

        const live = (await get('/matchup')).json();

        assert.equal(live.weeklyRanks.teams.length, options.peerStatus === 'midevent' ? 4 : 2);
    }
});

test('carries a bye forward without crediting an unfinished pairing in the same week', async (t) => {
    const { app, headers } = await fixture(t, {
        additionalPair: 'rotating-bye',
        respond(path) {
            if (!path.endsWith(';week=2')) return undefined;
            return yahooLeagueFixture(path, { additionalPair: 'rotating-bye', peerStatus: 'midevent' });
        }
    });

    const response = await app.inject({ url: leaguePath + '/season?week=2', headers });
    const season = yahooResponses.season.parse(response.json());
    const points = new Map(season.teams.map((team) => [team.teamKey, team.values['12']]));

    assert.equal(season.coverage, 'partial');
    assert.equal(points.get(leagueKey + '.t.3'), 40);
    assert.equal(points.get(leagueKey + '.t.1'), 30);

    assert.equal(points.has(leagueKey + '.t.4'), false);
    assert.equal(points.has(leagueKey + '.t.5'), false);
});
