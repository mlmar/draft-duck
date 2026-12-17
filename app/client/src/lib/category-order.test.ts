import { CAT_KEYS, type YahooCategory } from '@draft-duck/core';
import { describe, expect, it } from 'vitest';
import { orderedCats, orderedLeagueCategories } from './category-order';

describe('category display order', () => {
    it('puts percentages first and turnovers last regardless of profile order', () => {
        expect(orderedCats(CAT_KEYS)).toEqual(['fgPct', 'ftPct', 'fg3', 'pts', 'trb', 'ast', 'stl', 'blk', 'tov']);
        expect(orderedCats(['tov', 'pts', 'fgPct', 'pts'])).toEqual(['fgPct', 'pts', 'tov']);
    });

    it('keeps unsupported league stats at the end in their original order without changing source data', () => {
        const categories: YahooCategory[] = [
            { id: 'dd', label: 'DD', key: null, direction: 'higher' },
            { id: 'to', label: 'TO', key: 'tov', direction: 'lower' },
            { id: 'a', label: 'AST', key: 'ast', direction: 'higher' },
            { id: 'min', label: 'MIN', key: null, direction: 'higher' }
        ];

        const columns = orderedLeagueCategories(categories);

        expect(columns.map((category) => category.id)).toEqual(['a', 'to', 'dd', 'min']);
        expect(categories[0]?.id).toBe('dd');
    });
});
