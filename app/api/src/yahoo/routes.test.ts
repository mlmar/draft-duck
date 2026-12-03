import assert from 'node:assert/strict';
import { createHash, randomBytes } from 'node:crypto';
import { test, type TestContext } from 'node:test';
import type {
    YahooLeague,
    YahooLeagueOption,
    YahooMatchup,
    YahooRecommendations,
    YahooRosterBuild,
    YahooSeason
} from '@draft-duck/core';
import { YahooTestStore } from '../../test/yahoo-fixtures.ts';
import { yahooLeagueFixture, type YahooFixtureOptions } from '../../test/yahoo-league-fixtures.ts';
import { buildApp } from '../app.ts';
import { createYahooAuthService } from './auth.ts';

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
    options: YahooFixtureOptions & { respond?: (path: string) => Response | undefined } = {}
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
        async yahooFetch(input, init) {
            const url = new URL(String(input));
            assert.equal(url.origin, 'https://fantasysports.yahooapis.com');
            assert.equal(url.searchParams.get('format'), 'json');
            assert.equal(new Headers(init?.headers).get('Authorization'), 'Bearer fixture-provider-token');
            assert.equal(init?.redirect, 'error');
            assert.ok(init?.signal);

            const path = url.pathname.replace('/fantasy/v2/', '');
            requests.push(path);
            return options.respond?.(path) ?? yahooLeagueFixture(path, options);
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
    assert.match(requests[1] ?? '', /users;use_login=1.*\/teams$/);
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

test('compares current league rosters using sampled Yahoo rates and shooting volume', async (t) => {
    const { app, headers, requests } = await fixture(t, { indexedRoster: true, sparsePlayerSamples: true });
    const response = await app.inject({ url: leaguePath + '/roster-build', headers });

    assert.equal(response.statusCode, 200, response.body);
    assert.equal(response.headers['cache-control'], 'private, no-store');
    assert.deepEqual(response.json<YahooRosterBuild>(), {
        strengths: { '12': 0, '19': 0, '5': 0 },
        coverage: 'complete'
    });

    const teamReads = requests.filter((path) => path.endsWith('/roster/players/stats'));
    assert.deepEqual(teamReads.sort(), [
        `team/${leagueKey}.t.1/roster/players/stats`,
        `team/${leagueKey}.t.2/roster/players/stats`
    ]);
    assert.ok(requests.every((path) => !path.includes('players;status=')));
});

test('keeps comparable roster percentiles when a player sample is missing', async (t) => {
    const { app, headers } = await fixture(t, { missingRosterSample: true });
    const response = await app.inject({ url: leaguePath + '/roster-build', headers });

    assert.equal(response.statusCode, 200, response.body);
    assert.deepEqual(response.json<YahooRosterBuild>(), {
        strengths: { '12': 0, '19': 0, '5': 0 },
        coverage: 'partial'
    });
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
