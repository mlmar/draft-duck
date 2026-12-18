import type { CatKey, YahooCategory } from '@draft-duck/core';

// Keep display order independent of profile selection order and scoring tie-breaks.
export const DISPLAY_CATEGORIES = [
    'fgPct',
    'ftPct',
    'fg3',
    'pts',
    'trb',
    'ast',
    'stl',
    'blk',
    'tov'
] as const satisfies readonly CatKey[];

export function orderedCats(enabled: readonly CatKey[]) {
    return DISPLAY_CATEGORIES.filter((key) => enabled.includes(key));
}

export function orderedLeagueCategories<T extends Pick<YahooCategory, 'key'>>(categories: readonly T[]) {
    function position({ key }: T) {
        return key === null ? DISPLAY_CATEGORIES.length : DISPLAY_CATEGORIES.indexOf(key);
    }

    // A stable sort preserves Yahoo's relative order for unsupported stats.
    return [...categories].sort((a, b) => position(a) - position(b));
}
