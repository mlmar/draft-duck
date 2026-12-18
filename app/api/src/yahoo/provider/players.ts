import {
    isYahooReserveSlot,
    type YahooDropCandidate,
    type YahooLabPlayerSample,
    type YahooProduction,
    type YahooRosterPlayer,
    type YahooSeasonStatSource
} from '@draft-duck/core';

import {
    PLAYER_KEY,
    type Fields,
    fields,
    fieldsWithIndexedEntry,
    string,
    numeric,
    flag,
    requiredKey,
    requiredName
} from './parsing.ts';
import { type StatDefinition, type MemberLeague, labelKey, statValues, creditedValues } from './categories.ts';

type PlayerStats = { reported: Fields; stats: Map<string, string | number> };
type Player = PlayerStats & { roster: YahooRosterPlayer };
type PlayerProduction = { player: YahooDropCandidate; sample: 'ready' | 'no-games' | 'missing' };

export function playerStats(data: unknown): PlayerStats {
    return { reported: fieldsWithIndexedEntry(data), stats: statValues(data) };
}

function findStat(stats: Map<string, string | number>, definitions: StatDefinition[], labels: readonly string[]) {
    for (const stat of definitions) {
        if (labels.includes(labelKey(stat.label)) || labels.includes(labelKey(stat.officialName ?? ''))) {
            const value = stats.get(stat.id);
            if (value !== undefined) return value;
        }
    }
}

/** Yahoo exposes shooting volume through individual stats or a display-only made/attempted pair. */
export function shootingTotals(
    stats: Map<string, string | number>,
    metadata: StatDefinition[],
    divisor = 1
): YahooProduction['shooting'] {
    const result: YahooProduction['shooting'] = {};
    const shots = [
        { key: 'fgPct', made: ['FGM'], attempted: ['FGA'], combined: ['FGM/A', 'FGM/FGA'] },
        { key: 'ftPct', made: ['FTM'], attempted: ['FTA'], combined: ['FTM/A', 'FTM/FTA'] }
    ] as const;

    for (const shot of shots) {
        let made = numeric(findStat(stats, metadata, shot.made));
        let attempted = numeric(findStat(stats, metadata, shot.attempted));

        if (made === null || attempted === null) {
            const compound = string(findStat(stats, metadata, shot.combined));
            const [partMade, partAttempted] = compound?.split('/') ?? [];
            made = numeric(partMade);
            attempted = numeric(partAttempted);
        }

        if (made !== null && attempted !== null && made >= 0 && attempted >= made) {
            result[shot.key] = { made: made / divisor, attempted: attempted / divisor };
        }
    }
    return result;
}

/** Keep the selected roster slot separate from positions the player can fill. */
export function player(data: Fields, roster: Fields): Player {
    const selected = fields(data.selected_position);
    const position = string(selected.position);
    const metadata = fields(data.name);
    const positions: unknown[] = Array.isArray(data.eligible_positions) ? data.eligible_positions : [];
    const eligiblePositions = positions.flatMap((entry) => {
        const eligiblePosition = string(fields(entry).position ?? entry);
        return eligiblePosition ? [eligiblePosition] : [];
    });

    // Unknown drop status, injured-list positions, and Yahoo lock markers rule out a suggested drop.
    const canDrop =
        flag(data.is_undroppable) === false &&
        flag(data.is_locked) !== true &&
        flag(selected.is_locked) !== true &&
        flag(data.is_editable) !== false &&
        flag(roster.is_editable) !== false &&
        position !== null &&
        !isYahooReserveSlot(position);

    return {
        roster: {
            playerKey: requiredKey(data.player_key, PLAYER_KEY),
            name: requiredName(metadata.full ?? data.name),
            position,
            eligiblePositions,
            canDrop
        },
        ...playerStats(data.player_stats)
    };
}

export function production(entry: Player, league: MemberLeague, metadata: StatDefinition[]): PlayerProduction {
    const sample = normalizePlayerProduction(entry, league, metadata);
    return {
        player: {
            playerKey: entry.roster.playerKey,
            name: entry.roster.name,
            positions: entry.roster.eligiblePositions,
            ...(sample.status === 'ready' ? sample.production : { values: {}, shooting: {} })
        },
        sample: sample.status
    };
}

/** Only season totals need a games-played divisor. An unlabeled batch cannot establish the stat period. */
export function normalizePlayerProduction(
    { reported, stats }: PlayerStats,
    league: MemberLeague,
    metadata: StatDefinition[],
    batchSource?: YahooSeasonStatSource
): YahooLabPlayerSample {
    const missing = { status: 'missing' } as const;
    const season = string(reported.season);
    const split = string(reported.coverage_type);
    const expectedSplit = split === (batchSource ?? 'season');
    const expectedSeason = league.season !== null && season === league.season;
    const wrongPeriod = batchSource
        ? !expectedSplit || !expectedSeason
        : (split !== null && !expectedSplit) || (season !== null && league.season !== null && !expectedSeason);
    if (wrongPeriod) return missing;

    const reportedGames = findStat(stats, metadata, ['GP', 'GAMESPLAYED']);
    const games = numeric(reportedGames);
    if (games === 0) return { status: 'no-games' };

    const averages = batchSource === 'average_season';
    const validGames = games !== null && Number.isInteger(games) && games > 0;
    if (!validGames && (!averages || reportedGames !== undefined)) return missing;

    const divisor = averages ? 1 : (games ?? 1);
    const values = creditedValues(league.categories, stats);
    const shooting = shootingTotals(stats, metadata, divisor);
    const hasProduction =
        Object.values(values).some((value) => value !== null && value > 0) ||
        Object.values(shooting).some(({ attempted }) => attempted > 0);
    // Without GP, an empty or all-zero average can be Yahoo's placeholder for a player who never appeared.
    if (!validGames && !hasProduction) return missing;

    for (const category of league.categories) {
        const value = values[category.id];
        if (
            value !== undefined &&
            value !== null &&
            category.key !== 'fgPct' &&
            category.key !== 'ftPct' &&
            !category.label.includes('%')
        ) {
            values[category.id] = value / divisor;
        }
    }

    return { status: 'ready', production: { values, shooting } };
}

export function canFillSlot(slot: string, positions: string[]) {
    const eligible = positions
        .map((position) => position.toUpperCase())
        .filter((position) => !isYahooReserveSlot(position));
    if (slot === 'BN' || slot === 'UTIL') return eligible.length > 0;
    if (slot === 'G') return eligible.some((position) => position === 'PG' || position === 'SG' || position === 'G');
    if (slot === 'F') return eligible.some((position) => position === 'SF' || position === 'PF' || position === 'F');
    return eligible.includes(slot);
}
