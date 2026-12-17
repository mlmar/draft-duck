import type { DraftProfile, YahooLeague } from '@draft-duck/core';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { LeagueMatchup } from './league-results';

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

const profile: DraftProfile = {
    leagueSize: 12,
    draftRounds: 13,
    draftType: 'snake',
    enabledCats: ['pts', 'fgPct'],
    stances: { fgPct: 'punt' }
};

function scoreboard(hasSavedBuild: boolean) {
    return renderToStaticMarkup(
        createElement(LeagueMatchup, {
            league,
            profile,
            hasSavedBuild,
            loading: false,
            onViewStrategy: () => {},
            matchup: {
                week: 1,
                startsOn: null,
                endsOn: null,
                coverage: 'complete',
                categories: league.categories,
                teams: [
                    { teamKey: 'home', name: 'Home', values: { pts: 20, fg: 0.5 } },
                    { teamKey: 'away', name: 'Away', values: { pts: 22, fg: 0.4 } }
                ],
                results: [
                    { categoryId: 'pts', outcome: 'behind' },
                    { categoryId: 'fg', outcome: 'ahead' }
                ]
            }
        })
    );
}

describe('weekly scoreboard', () => {
    it('shows one row per stat with saved priorities and the roster shortcut', () => {
        const html = scoreboard(true);

        expect(html.match(/<tr /g)).toHaveLength(3);
        expect(html.indexOf('FG%')).toBeLessThan(html.indexOf('PTS'));
        expect(html).toContain('Ahead by 10 pp');
        expect(html).toContain('Behind by 2');

        expect(html).toContain('Priority');
        expect(html).toContain('Punt');
        expect(html).not.toContain('Best fit');
        expect(html).toContain('View roster comparison');
    });

    it('omits the build caption and priority column without a saved build', () => {
        const html = scoreboard(false);

        expect(html).not.toContain('Saved build');
        expect(html).not.toContain('Priority');
        expect(html).not.toContain('Punt');
        expect(html).toContain('View roster comparison');
    });
});
