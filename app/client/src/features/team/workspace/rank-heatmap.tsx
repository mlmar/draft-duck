import { orderedLeagueCategories } from '@/shared/categories/category-order';
import { LeagueStatus, StatPlaceholder } from '@/features/team/workspace/league-loading';
import { statValue } from '@/shared/formatting/format-stats';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/shared/ui/table';
import { categoryRankPercentiles, compareMatchupCategories, ordinal } from '@draft-duck/core';
import type {
    DraftProfile,
    YahooCategory,
    YahooMatchup,
    YahooLeague,
    YahooRosterBuild,
    YahooSeason,
    YahooTeamStats
} from '@draft-duck/core';
import { cn } from 'cn';
import { useId } from 'react';
import {
    statCell,
    wrappingHeading,
    TeamName,
    savedPriority,
    rankBackground,
    countCategoryOutcomes
} from './result-table';

function TeamComparisonScore({
    categories,
    yourTeam,
    opponent,
    pairing
}: {
    categories: YahooCategory[];
    yourTeam: YahooTeamStats;
    opponent: YahooTeamStats;
    pairing?: Pick<YahooMatchup, 'teams' | 'results'>;
}) {
    // Only the scheduled opponent has an official score. Other comparisons are hypothetical.
    const scheduled = pairing && pairing.teams.some((team) => team.teamKey === opponent.teamKey);
    const results = scheduled
        ? pairing.results
        : compareMatchupCategories(categories, [yourTeam, opponent], yourTeam.teamKey);
    const { ahead, behind, tied, unavailable } = countCategoryOutcomes(results.map(({ outcome }) => outcome));
    if (ahead + behind + tied === 0) return null;

    const record = tied ? `${ahead}–${behind}–${tied}` : `${ahead}–${behind}`;

    return (
        <span className='block text-sm font-normal text-muted-foreground tabular-nums'>
            <span aria-hidden='true'>({record})</span>
            <span className='sr-only'>
                Your category score. Wins {ahead}, losses {behind}, ties {tied}.
                {unavailable > 0 &&
                    ` ${unavailable} ${unavailable === 1 ? 'category was' : 'categories were'} unavailable.`}
            </span>
        </span>
    );
}

export function LeagueRankHeatmap({
    ranked,
    pairing,
    profile,
    userTeamKey,
    title,
    label,
    notice,
    loading = false,
    basis = 'credited'
}: {
    pairing?: Pick<YahooMatchup, 'teams' | 'results'>;
    ranked: Pick<YahooSeason, 'categories' | 'ranks'> & { teams: (YahooTeamStats & { partial?: boolean })[] };
    profile: DraftProfile | null;
    userTeamKey: string;
    title: string;
    label: string;
    notice?: string;
    loading?: boolean;
    basis?: 'credited' | 'roster' | 'weekly';
}) {
    const headingId = useId();
    const isRoster = basis === 'roster';
    const teamColumn = 'sticky left-0 z-10 w-28 bg-card text-sm sm:w-36';
    const columns = orderedLeagueCategories(ranked.categories);
    const categoryCell = cn(statCell, 'px-2 sm:px-3');
    const yourTeam = ranked.teams.find((team) => team.teamKey === userTeamKey);
    const otherTeams = ranked.teams.filter((team) => team.teamKey !== userTeamKey);
    const orderedTeams = yourTeam ? [yourTeam, ...otherTeams] : otherTeams;
    const percentiles = categoryRankPercentiles(ranked.ranks);
    const ranks = new Map<string, Map<string, number>>();

    for (const { categoryId, teamKey, rank } of ranked.ranks) {
        const categoryRanks = ranks.get(categoryId) ?? new Map<string, number>();
        categoryRanks.set(teamKey, rank);
        ranks.set(categoryId, categoryRanks);
    }

    return (
        <section aria-labelledby={headingId} className='min-w-0'>
            <h3 id={headingId} className='panel-title mb-2'>
                {title}
            </h3>
            {isRoster && (
                <p className='mt-0 max-w-prose text-sm text-muted-foreground'>
                    Current roster rates use Yahoo season samples. Counting stats are averaged per player, shooting
                    percentages use combined makes and attempts, and fewer turnovers rank higher. Ranks count teams with
                    available stats.{profile && ' Category headers show your saved priorities.'}
                </p>
            )}
            {!isRoster && (
                <p className='mt-0 mb-2 text-sm text-muted-foreground'>
                    {basis === 'weekly' ? 'Weekly totals from Yahoo.' : 'Season totals from Yahoo.'} Ranks count teams
                    with available totals.{profile && ' Category headers show your saved priorities.'}
                </p>
            )}
            {basis === 'weekly' && (
                <LeagueStatus>
                    {notice && (
                        <p role='status' className='m-0'>
                            {notice}
                        </p>
                    )}
                </LeagueStatus>
            )}
            <Table
                aria-busy={loading}
                containerLabel={label}
                containerClassName='panel-surface'
                className='table-fixed'
                style={{ minWidth: `${9 + 5 * ranked.categories.length}rem` }}
            >
                <TableHeader className='bg-muted'>
                    <TableRow>
                        <TableHead scope='col' className={teamColumn}>
                            Team
                        </TableHead>
                        {columns.map((category) => (
                            <TableHead key={category.id} scope='col' className={cn(categoryCell, wrappingHeading)}>
                                {category.label}
                                {profile && (
                                    <span className='block font-normal text-muted-foreground'>
                                        {savedPriority(category, profile)}
                                    </span>
                                )}
                            </TableHead>
                        ))}
                    </TableRow>
                </TableHeader>
                <TableBody>
                    {orderedTeams.map((team) => (
                        <TableRow key={team.teamKey}>
                            <TableHead
                                scope='row'
                                className={cn(
                                    teamColumn,
                                    'max-md:py-1',
                                    team.teamKey === userTeamKey && 'bg-secondary font-semibold'
                                )}
                            >
                                <TeamName name={team.name} isYours={team.teamKey === userTeamKey} />
                                <div className='min-h-5 text-sm font-normal text-muted-foreground'>
                                    {isRoster && team.partial && 'Partial stats'}
                                    {!isRoster && !loading && yourTeam && team.teamKey !== userTeamKey && (
                                        <TeamComparisonScore
                                            categories={ranked.categories}
                                            yourTeam={yourTeam}
                                            opponent={team}
                                            pairing={pairing}
                                        />
                                    )}
                                </div>
                            </TableHead>
                            {columns.map((category) => {
                                const value = team.values[category.id];
                                const rank = ranks.get(category.id)?.get(team.teamKey);
                                const strength = percentiles.get(category.id)?.get(team.teamKey);

                                return (
                                    <TableCell
                                        key={category.id}
                                        className={categoryCell}
                                        style={rankBackground(strength?.percentile)}
                                    >
                                        <span className='block h-6 leading-6'>
                                            {loading && <StatPlaceholder />}
                                            {!loading && value == null && (
                                                <>
                                                    <span aria-hidden='true'>–</span>
                                                    <span className='sr-only'>Unavailable</span>
                                                </>
                                            )}
                                            {!loading && value != null && statValue(category, value)}
                                        </span>
                                        <span className='block min-h-5 text-sm text-muted-foreground'>
                                            {rank !== undefined && strength && ordinal(rank)}
                                        </span>
                                    </TableCell>
                                );
                            })}
                        </TableRow>
                    ))}
                </TableBody>
            </Table>
        </section>
    );
}

export function LeagueRosterHeatmap({
    league,
    profile,
    build,
    loading
}: {
    league: Pick<YahooLeague, 'categories' | 'teams' | 'userTeamKey'>;
    profile: DraftProfile | null;
    build?: YahooRosterBuild;
    loading: boolean;
}) {
    const categories = league.categories.filter(({ key }) => key !== null);
    if (!categories.length) return null;

    return (
        <LeagueRankHeatmap
            ranked={{
                categories,
                teams: build?.teams ?? league.teams.map(({ teamKey, name }) => ({ teamKey, name, values: {} })),
                ranks: build?.ranks ?? []
            }}
            profile={profile}
            userTeamKey={league.userTeamKey}
            title='All teams’ roster averages'
            label='All teams’ roster averages by category'
            basis='roster'
            loading={loading}
        />
    );
}
