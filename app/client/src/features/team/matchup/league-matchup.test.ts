import type { YahooMatchup, YahooTeamStats, YahooLeague } from '@draft-duck/core';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { LeagueMatchup, LeagueWeek } from './league-matchup';

const league: YahooLeague = {
    leagueKey: 'league',
    name: 'League',
    season: '2026',
    userTeamKey: 'home',
    teams: [],
    rosterPositions: [],
    categories: [
        { id: 'pts', key: 'pts', label: 'PTS', direction: 'higher' },
        { id: 'fg', key: 'fgPct', label: 'FG%', direction: 'higher' }
    ]
};

const teams: YahooTeamStats[] = [
    { teamKey: 'home', name: 'Home', values: { pts: 20, fg: 0.5 } },
    { teamKey: 'away', name: 'Away', values: { pts: 22, fg: 0.4 } }
];

function scoreboard(peers: YahooTeamStats[] = []) {
    return renderToStaticMarkup(
        createElement(LeagueMatchup, {
            league,
            loading: false,
            onViewStrategy: () => {},
            matchup: {
                week: 1,
                startsOn: null,
                endsOn: null,
                coverage: 'complete',
                categories: league.categories,
                teams,
                weeklyRanks: {
                    categories: league.categories,
                    teams: [...teams, ...peers],
                    ranks: [],
                    coverage: 'complete'
                },
                results: [
                    { categoryId: 'pts', outcome: 'behind' },
                    { categoryId: 'fg', outcome: 'ahead' }
                ]
            }
        })
    );
}

describe('weekly scoreboard', () => {
    it('pairs each insight with its margin and highlights only the leading stat', () => {
        const html = scoreboard([
            { teamKey: 'third', name: 'Third', values: { pts: 18, fg: 0.35 } },
            { teamKey: 'fourth', name: 'Fourth', values: { pts: 26, fg: 0.55 } }
        ]);

        expect(html.match(/<tr /g)).toHaveLength(3);
        expect(html.match(/scope="col"/g)).toHaveLength(4);
        expect(html).toMatch(/>Category<.*>You<.*>Them<.*>Gap</);
        expect(html.indexOf('FG%')).toBeLessThan(html.indexOf('PTS'));

        expect(html).toContain('<strong class="block">Large lead</strong>+10%');
        expect(html).toContain('<strong class="block">Close deficit</strong>-2');
        expect(html).not.toContain('bg-secondary');
        expect(html.match(/ Leading</g)).toHaveLength(2);
        expect(html).toMatch(/font-semibold[^>]+>50%/);
        expect(html).toMatch(/font-semibold[^>]+>22</);

        expect(html).not.toContain('Priority');
        expect(html).not.toContain('Your Build');
        expect(html).toContain('View roster rankings');
    });

    it('shows a narrow lead above its signed gap', () => {
        const html = scoreboard([
            { teamKey: 'third', name: 'Third', values: { fg: 0.2 } },
            { teamKey: 'fourth', name: 'Fourth', values: { fg: 0.7 } }
        ]);

        expect(html).toContain('<strong class="block">Narrow lead</strong>+10%');
        expect(html).not.toContain('Ahead by');
        expect(html).not.toContain('Behind by');
    });

    it('keeps margins and winners without inventing severity when peer data is missing', () => {
        const html = scoreboard();

        expect(html).toContain('+10%');
        expect(html).toContain('-2');
        expect(html).not.toContain('bg-secondary');
        expect(html.match(/ Leading</g)).toHaveLength(2);
        expect(html).not.toContain('background-color');
    });
});

it('shows a verified first meeting and dashes before either team has scored', () => {
    const empty = { wins: 0, losses: 0, ties: 0 };
    const html = renderToStaticMarkup(
        createElement(LeagueMatchup, {
            league,
            loading: false,
            onViewStrategy: () => {},
            series: { meetings: empty, categories: empty },
            matchup: {
                week: 1,
                startsOn: null,
                endsOn: null,
                categories: league.categories,
                coverage: 'unavailable',
                teams: teams.map((team) => ({ ...team, values: {} })),
                results: []
            }
        })
    );

    expect(html).toContain('Season series 0-0');
    expect(html).toContain('Categories 0-0');
    expect(html).toContain('–');
    expect(html).not.toContain('Unavailable');
    expect(html).not.toContain('Category score');
});

it('uses the official score only for the scheduled opponent in the weekly heatmap', () => {
    const peer = { ...teams[1]!, teamKey: 'third', name: 'Third' };
    const matchup: YahooMatchup = {
        week: 2,
        startsOn: null,
        endsOn: null,
        coverage: 'complete',
        categories: league.categories,
        teams,
        weeklyRanks: { categories: league.categories, teams: [...teams, peer], ranks: [], coverage: 'complete' },
        results: [
            { categoryId: 'pts', outcome: 'behind' },
            { categoryId: 'fg', outcome: 'tied' }
        ]
    };

    const props = { league, matchup, loading: false };
    const header = renderToStaticMarkup(createElement(LeagueMatchup, { ...props, onViewStrategy: () => {} }));
    const weekly = renderToStaticMarkup(createElement(LeagueWeek, { ...props, profile: null }));

    expect(header).toContain('0–1–1');
    expect(weekly).toMatch(/Away.*\(0–1–1\).*Third.*\(1–1\)/);
});
