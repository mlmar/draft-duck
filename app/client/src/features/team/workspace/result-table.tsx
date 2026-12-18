import { priorityLabels } from '@/features/team/roster/roster-insights';
import type {
    DraftProfile,
    YahooCategory,
    YahooLeague,
    YahooMatchupResult,
    YahooSeason,
    YahooTeamStats
} from '@draft-duck/core';

export const statCell = 'text-right text-sm tabular-nums';
export const wrappingHeading = 'whitespace-normal max-md:py-1';

export function TeamName({ name, isYours }: { name: string; isYours?: boolean }) {
    return (
        <span className='whitespace-normal wrap-anywhere'>
            {name}
            {isYours && ' (you)'}
        </span>
    );
}

export function savedPriority(category: YahooCategory, profile: DraftProfile) {
    if (!category.key || !profile.enabledCats.includes(category.key)) return 'Outside build';

    return priorityLabels[profile.stances[category.key] ?? 'neutral'];
}

export function rankBackground(percentile: number | undefined) {
    if (percentile === undefined) return undefined;

    const distance = Math.abs(percentile - 50) * 2;
    const color = percentile > 50 ? 'var(--heat-good)' : 'var(--heat-bad)';
    return { backgroundColor: `color-mix(in oklch, var(--muted), ${color} ${distance}%)` };
}

export function countCategoryOutcomes(outcomes: YahooMatchupResult['outcome'][]) {
    const score = { ahead: 0, behind: 0, tied: 0, unavailable: 0 };
    for (const outcome of outcomes) score[outcome]++;
    return score;
}

/** Supply the team rows during loading and fill in teams omitted from a Yahoo result. */
export function withLeagueTeams(league: YahooLeague, season?: YahooSeason) {
    const teams = new Map<string, YahooTeamStats>();
    for (const { teamKey, name } of league.teams) teams.set(teamKey, { teamKey, name, values: {} });
    for (const team of season?.teams ?? []) teams.set(team.teamKey, team);

    return {
        categories: season?.categories ?? league.categories,
        teams: [...teams.values()],
        ranks: season?.ranks ?? []
    };
}
