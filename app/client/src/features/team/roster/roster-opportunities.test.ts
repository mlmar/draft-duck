import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { analyzeYahooRosterBuild, compareYahooRosterOpportunities, type YahooCategory } from '@draft-duck/core';
import { RosterStrategy } from './roster-strategy';
import { RosterOpportunities } from './roster-opportunities';

const categories: YahooCategory[] = [
    { id: 'pts', label: 'PTS', direction: 'higher', key: 'pts' },
    { id: 'to', label: 'TO', direction: 'lower', key: 'tov' }
];

function comparison(scores: number[]) {
    const teams = scores.map((pts, index) => ({
        teamKey: String(index),
        name: String(index),
        players: [{ values: { pts, to: index === 0 ? 1 : 3 }, shooting: {} }],
        partial: false
    }));
    const build = analyzeYahooRosterBuild(categories, teams, '0');
    const rows = compareYahooRosterOpportunities(build, categories, '0');

    return { build, rows };
}

function renderOpportunities(scores: number[]) {
    const { rows } = comparison(scores);
    return renderToStaticMarkup(
        createElement(RosterOpportunities, { rows, season: '2026', loading: false, headingRef: null })
    );
}

describe('roster opportunity gaps', () => {
    it('matches gaps to category IDs and offers rate details without a saved profile', () => {
        const { build, rows } = comparison([12, 16, 18, 20]);

        const html = renderToStaticMarkup(
            createElement(RosterStrategy, {
                categories,
                actual: build,
                opportunities: [...rows].reverse(),
                saved: null,
                season: '2026',
                userTeamKey: '0',
                loading: false,
                headingRef: null
            })
        );

        expect(html.match(/aria-expanded="false"/g)).toHaveLength(2);
        expect(html).toMatch(/PTS<\/button>.*?>-6<.*?TO<\/button>.*?>\+2</);
        expect(html).not.toContain('Your Build');
    });

    it('uses the same column widths for skeletons and results', () => {
        const loading = renderToStaticMarkup(
            createElement(RosterOpportunities, { season: '2026', loading: true, headingRef: null })
        );
        const loaded = renderOpportunities([12, 16, 18, 20]);
        const columns = /<colgroup>.*?<\/colgroup>/;

        expect(loading).toContain('table-fixed');
        expect(loading.match(columns)?.[0]).toBe(loaded.match(columns)?.[0]);
    });

    it('shows both shortfalls and favorable turnover margins', () => {
        const html = renderOpportunities([12, 16, 18, 20]);

        expect(html).toContain('>-6<');
        expect(html).toContain('>+2<');
        expect(html).not.toContain('Meets benchmark');
    });

    it('reports zero deficits when tied or ahead and withholds counts without enough peers', () => {
        const html = renderOpportunities([1.2, 1, 1.1, 1.3, 2]);

        expect(html).toMatch(/Below median<\/dt><dd[^>]*>0</);
        expect(html).toMatch(/At or above median<\/dt><dd[^>]*>2</);
        expect(html).toMatch(/PTS<\/th><td[^>]*>0</);

        const partial = renderOpportunities([18, 16, 20]);
        expect(partial).not.toContain('Below median');
        expect(partial).toContain('Unavailable comparisons');
    });
});
