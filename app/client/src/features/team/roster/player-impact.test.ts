import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { YahooCategory, YahooLabPlayerSample } from '@draft-duck/core';
import { PlayerImpact } from './player-impact';

const categories: YahooCategory[] = [
    { id: 'pts', label: 'PTS', key: 'pts', direction: 'higher' },
    { id: 'ast', label: 'AST', key: 'ast', direction: 'higher' },
    { id: 'to', label: 'TO', key: 'tov', direction: 'lower' }
];
const sample: YahooLabPlayerSample = {
    status: 'ready',
    production: { values: { pts: 20, ast: 8, to: 4 }, shooting: {} }
};

function renderImpact(overrides: Partial<Parameters<typeof PlayerImpact>[0]> = {}) {
    return renderToStaticMarkup(
        createElement(PlayerImpact, {
            categories,
            sample,
            included: true,
            loading: false,
            rates: { pts: 14, ast: 4, to: 2 },
            priorityIds: new Set(['pts', 'to']),
            ...overrides
        })
    );
}

describe('player contributions to the build', () => {
    it('labels both directions and leaves other strengths plain', () => {
        const html = renderImpact();

        expect(html).toContain('Helps build priority </span>PTS');
        expect(html).toContain('Hurts build priority </span>TO');
        expect(html).toContain('<span>AST</span>');
    });

    it('omits build indicators when priorities are absent', () => {
        const html = renderImpact({ priorityIds: new Set() });

        expect(html).toContain('<span>PTS</span>');
        expect(html).not.toContain('Hurts build');
        expect(html).not.toContain('<svg');
    });

    it('names missing priorities without hiding measured results or implying a complete comparison', () => {
        const stronger = renderImpact({ rates: { pts: 14 } });
        const weaker = renderImpact({ rates: { to: 2 } });

        expect(stronger).toContain('TO unavailable');
        expect(stronger).not.toContain('—');

        expect(weaker).toContain('Hurts build priority </span>TO');
        expect(weaker).toContain('PTS unavailable');
    });

    it('keeps loading, unavailable and excluded players distinct', () => {
        expect(renderImpact({ loading: true })).toContain('Loading stats');
        expect(renderImpact({ sample: { status: 'no-games' } })).toContain('No games played');
        expect(renderImpact({ sample: { status: 'missing' } })).toContain('Stats unavailable');
        expect(renderImpact({ included: false })).toContain('Outside comparison');
        expect(renderImpact({ rates: { ast: 4 } })).toContain('PTS, TO unavailable');
    });
});
