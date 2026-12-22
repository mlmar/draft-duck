import type { YahooCategory, YahooMatchup, YahooTeamStats } from './types.ts';

/** Require evidence for every scored week and weight shooting percentages by attempts. */
function total(category: YahooCategory, rows: YahooTeamStats[]) {
    const { key, id } = category;

    // Unknown Yahoo categories may be ratios. Never sum them as counts.
    if (!key) return null;

    if (key === 'fgPct' || key === 'ftPct') {
        let made = 0;
        let attempts = 0;
        for (const row of rows) {
            const shots = row.shooting?.[key];
            if (!shots) return null;

            made += shots.made;
            attempts += shots.attempted;
        }

        return attempts ? made / attempts : null;
    }

    let sum = 0;
    for (const row of rows) {
        const value = row.values[id];
        if (value == null) return null;

        sum += value;
    }

    return sum;
}

/** Carry earlier totals through a scheduled bye. Never credit a missing result as zero. */
export function seasonThrough(
    categories: YahooCategory[],
    weeks: YahooTeamStats[][],
    byeSchedules: readonly (ReadonlySet<string> | undefined)[] = []
) {
    const keys = new Set(weeks.flatMap((week) => week.map((team) => team.teamKey)));
    const lines = weeks.map((week) => new Map(week.map((team) => [team.teamKey, team])));

    return [...keys].flatMap((key) => {
        const rows: YahooTeamStats[] = [];
        for (const [index, week] of lines.entries()) {
            const team = week.get(key);
            if (team) {
                rows.push(team);
                continue;
            }

            // Only the idle team carries forward. A scheduled team with no final score is incomplete.
            const scheduled = byeSchedules[index];
            if (!scheduled || scheduled.has(key)) return [];
        }

        const last = rows.at(-1);
        if (!last) return [];

        const values = Object.fromEntries(categories.map((category) => [category.id, total(category, rows)]));
        return [{ teamKey: last.teamKey, name: last.name, values }];
    });
}

/** An incomplete meeting cannot establish the combined category record. */
export function seasonSeries(weeks: YahooMatchup[], opponent: string, user: string) {
    const meetings = { wins: 0, losses: 0, ties: 0 };
    const categories = { wins: 0, losses: 0, ties: 0 };

    for (const week of weeks) {
        if (!week.teams.some((team) => team.teamKey === opponent)) continue;

        let margin = 0;
        for (const { outcome } of week.results) {
            if (outcome === 'unavailable') return null;

            if (outcome === 'ahead') {
                categories.wins++;
                margin++;
            } else if (outcome === 'behind') {
                categories.losses++;
                margin--;
            } else categories.ties++;
        }

        // Yahoo can break a tie in the meeting without changing the category record.
        if (week.winner) margin = week.winner === user ? 1 : -1;
        if (week.tied) margin = 0;

        if (margin > 0) meetings.wins++;
        else if (margin < 0) meetings.losses++;
        else meetings.ties++;
    }

    return { meetings, categories };
}
