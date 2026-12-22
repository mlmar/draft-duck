import {
    rankSeasonCategories,
    type YahooCategory,
    type YahooCoverage,
    type YahooSeason,
    type YahooTeamStats
} from '@draft-duck/core';
import { invalidYahooResponse } from './transport.ts';

import {
    TEAM_KEY,
    type Fields,
    fieldsWithIndexedEntry,
    collection,
    string,
    numeric,
    requiredKey,
    requiredName
} from './parsing.ts';
import { type MemberLeague, statValues, creditedValues, matchesStatPeriod } from './categories.ts';
import { shootingTotals } from './players.ts';

export function teamStats(
    team: Fields,
    league: MemberLeague,
    coverage: 'season' | 'week',
    week?: number | null
): YahooTeamStats {
    const reported = fieldsWithIndexedEntry(team.team_stats);
    // A response for another scoring window cannot establish a credited result for this view.
    const stats = matchesStatPeriod(reported, league, coverage, week)
        ? statValues(reported)
        : new Map<string, string | number>();
    return {
        teamKey: requiredKey(team.team_key, TEAM_KEY),
        name: requiredName(team.name),
        values: creditedValues(league.categories, stats),
        shooting: shootingTotals(stats, league.statDefinitions)
    };
}

export function getYahooCoverage(categories: YahooCategory[], teams: YahooTeamStats[]): YahooCoverage {
    let available = 0;

    for (const team of teams) {
        for (const category of categories) {
            const value = team.values[category.id];
            if (value !== undefined && value !== null) available++;
        }
    }

    if (!available) return 'unavailable';
    return available === categories.length * teams.length ? 'complete' : 'partial';
}

export function inScoreboardWeek(matchup: Fields, week: number | null) {
    if (week === null) return true;

    const reportedWeek = numeric(matchup.week);
    if (reportedWeek !== null) return reportedWeek === week;

    // An undated pairing inherits the scoreboard week unless its stat rows identify a different week.
    const teamWeeks = collection(matchup.teams, 'team')
        .map((team) => numeric(fieldsWithIndexedEntry(team.team_stats).week))
        .filter((teamWeek) => teamWeek !== null);
    return teamWeeks.length === 0 || teamWeeks.includes(week);
}

/** A bye requires a complete schedule, even when some scheduled teams have no final scores. */
export function byeSchedule(league: MemberLeague, matchups: Fields[]) {
    if (league.expectedTeams !== matchups.length * 2 + 1) return undefined;

    const scheduled = new Set<string>();
    for (const matchup of matchups) {
        const teams = collection(matchup.teams, 'team');
        if (teams.length !== 2) return undefined;

        for (const team of teams) {
            const key = string(team.team_key);
            if (!key || !TEAM_KEY.test(key) || !key.startsWith(league.leagueKey + '.t.') || scheduled.has(key)) {
                return undefined;
            }

            scheduled.add(key);
        }
    }

    return scheduled;
}

/** A scoreboard can omit teams on a bye, or contain results for different scoring weeks. */
export function scoreboardRanks(
    league: MemberLeague,
    matchups: Fields[],
    week: number | null,
    historical: boolean
): YahooSeason {
    const { categories, expectedTeams, leagueKey } = league;
    if (week === null || !Number.isInteger(week) || week < 1) {
        return { categories, teams: [], ranks: [], coverage: 'unavailable' };
    }

    const teamsByKey = new Map<string, YahooTeamStats | null>();
    let partial = false;
    for (const matchup of matchups) {
        // Older scoreboards can omit status. Explicitly provisional totals are live only.
        const unfinished = historical && matchup.status != null && matchup.status !== 'postevent';
        if (unfinished || matchup.status === 'preevent' || !inScoreboardWeek(matchup, week)) {
            partial = true;
            continue;
        }

        const pairing = collection(matchup.teams, 'team');
        if (!pairing.length) partial = true;

        for (const team of pairing) {
            const key = string(team.team_key);
            const reported = fieldsWithIndexedEntry(team.team_stats);
            if (
                !key ||
                !TEAM_KEY.test(key) ||
                !key.startsWith(`${leagueKey}.t.`) ||
                !string(team.name) ||
                !matchesStatPeriod(reported, league, 'week', week)
            ) {
                partial = true;
                continue;
            }

            const stats = teamStats(team, league, 'week', week);
            if (getYahooCoverage(categories, [stats]) === 'unavailable') {
                partial = true;
                continue;
            }

            if (teamsByKey.has(key)) {
                // Conflicting credited rows make this team's totals ambiguous for the league-wide ranking.
                teamsByKey.set(key, null);
                partial = true;
                continue;
            }

            teamsByKey.set(key, stats);
        }
    }

    const teams = [...teamsByKey.values()].filter((team) => team !== null);
    const coverage = getYahooCoverage(categories, teams);
    const missingTeams = expectedTeams !== null && teams.length !== expectedTeams;
    return {
        categories,
        teams,
        ranks: rankSeasonCategories(categories, teams),
        coverage: coverage === 'complete' && (partial || missingTeams) ? 'partial' : coverage
    };
}

export function validateTeams(teams: { teamKey: string }[], league: MemberLeague) {
    const keys = new Set(teams.map((team) => team.teamKey));
    if (keys.size !== teams.length || (league.expectedTeams !== null && teams.length !== league.expectedTeams)) {
        throw invalidYahooResponse();
    }
    if (!keys.has(league.userTeamKey) || [...keys].some((key) => !key.startsWith(`${league.leagueKey}.t.`))) {
        throw invalidYahooResponse();
    }
}
