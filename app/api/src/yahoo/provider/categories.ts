import { type CatKey, type YahooCategory, type YahooLeague } from '@draft-duck/core';

import { type Fields, fieldsWithIndexedEntry, collection, string, numeric, flag } from './parsing.ts';

const CATEGORY_KEYS = new Map<string, CatKey>([
    ['PTS', 'pts'],
    ['POINTS', 'pts'],
    ['REB', 'trb'],
    ['TOTALREBOUNDS', 'trb'],
    ['AST', 'ast'],
    ['ASSISTS', 'ast'],
    ['ST', 'stl'],
    ['STL', 'stl'],
    ['STEALS', 'stl'],
    ['BLK', 'blk'],
    ['BLOCKEDSHOTS', 'blk'],
    ['3PM', 'fg3'],
    ['3PTM', 'fg3'],
    ['3PTMADE', 'fg3'],
    ['3POINTSHOTSMADE', 'fg3'],
    ['FG3M', 'fg3'],
    ['FG%', 'fgPct'],
    ['FIELDGOALPERCENTAGE', 'fgPct'],
    ['FIELDGOALSPERCENTAGE', 'fgPct'],
    ['FT%', 'ftPct'],
    ['FREETHROWPERCENTAGE', 'ftPct'],
    ['FREETHROWSPERCENTAGE', 'ftPct'],
    ['TO', 'tov'],
    ['TOV', 'tov'],
    ['TURNOVERS', 'tov']
]);

export type StatDefinition = {
    id: string;
    label: string;
    officialName: string | null;
    key: CatKey | null;
    direction: 'higher' | 'lower';
    scoring: boolean;
};

export type MemberLeague = Omit<YahooLeague, 'teams'> & {
    expectedTeams: number | null;
    statDefinitions: StatDefinition[];
    finished: boolean;
    startWeek?: number;
};

export const labelKey = (label: string) => label.toUpperCase().replace(/[^A-Z0-9%/]/g, '');

/** Preserve Yahoo's scoring direction and map familiar categories to Draft Duck keys. */
export function definitions(stats: unknown): StatDefinition[] {
    return collection(stats, 'stat').flatMap((stat) => {
        const id = string(stat.stat_id);
        const label = string(stat.display_name) ?? string(stat.name);
        if (!id || !/^\d+$/.test(id) || !label) return [];

        const officialName = string(stat.name);
        const key = CATEGORY_KEYS.get(labelKey(label)) ?? CATEGORY_KEYS.get(labelKey(officialName ?? '')) ?? null;
        const order = string(stat.sort_order);
        const direction = order === '0' || (order === null && key === 'tov') ? 'lower' : 'higher';

        return [
            {
                id,
                label,
                officialName,
                key,
                direction,
                scoring: flag(stat.is_only_display_stat) !== true && flag(stat.enabled) !== false
            }
        ];
    });
}

export function statValues(stats: unknown) {
    const values = new Map<string, string | number>();
    for (const stat of collection(fieldsWithIndexedEntry(stats).stats, 'stat')) {
        const id = string(stat.stat_id);
        const value = stat.value;
        if (id && (typeof value === 'string' || typeof value === 'number')) values.set(id, value);
    }
    return values;
}

function percentage(value: string | number | undefined) {
    const raw = string(value);
    if (!raw) return null;

    const hasPercentSign = raw.endsWith('%');
    const numericValue = numeric(hasPercentSign ? raw.slice(0, -1) : raw);
    if (numericValue === null || numericValue < 0 || numericValue > 100) return null;
    if (hasPercentSign || numericValue > 1) return numericValue / 100;
    return numericValue;
}

export function creditedValues(categories: YahooCategory[], stats: Map<string, string | number>) {
    return Object.fromEntries(
        categories.map(({ id, key, label }) => {
            const value = stats.get(id);
            return [id, key === 'fgPct' || key === 'ftPct' || label.includes('%') ? percentage(value) : numeric(value)];
        })
    );
}

export function matchesStatPeriod(
    reported: Fields,
    league: MemberLeague,
    coverage: 'season' | 'week',
    week?: number | null
) {
    const sourceCoverage = string(reported.coverage_type);
    const sourceSeason = string(reported.season);
    const sourceWeek = numeric(reported.week);
    const wrongCoverage = sourceCoverage !== null && sourceCoverage !== coverage;
    const wrongSeason = sourceSeason !== null && league.season !== null && sourceSeason !== league.season;
    const wrongWeek =
        coverage === 'week' && week !== undefined && week !== null && sourceWeek !== null && sourceWeek !== week;

    return !wrongCoverage && !wrongSeason && !wrongWeek;
}
