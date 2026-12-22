import { orderedLeagueCategories } from '@/shared/categories/category-order';
import { LeagueStatus, StatPlaceholder } from '@/features/team/workspace/league-loading';
import { statValue } from '@/shared/formatting/format-stats';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/shared/ui/table';
import { categoryRankPercentiles, ordinal, yahooBuildWeight } from '@draft-duck/core';
import type { DraftProfile, YahooLeague, YahooSeason } from '@draft-duck/core';
import { cn } from 'cn';
import type { ReactNode } from 'react';
import {
    MissingResult,
    statCell,
    wrappingHeading,
    savedPriority,
    rankBackground,
    withLeagueTeams
} from '../workspace/result-table';
import { LeagueRankHeatmap } from '../workspace/rank-heatmap';

/** Show the manager's category positions followed by every Yahoo team total. */
export function LeagueSeason({
    week,
    season,
    league,
    profile,
    hasSavedBuild,
    loading,
    error,
    beforeTable
}: {
    week?: number;
    season?: YahooSeason;
    league: YahooLeague;
    profile: DraftProfile;
    hasSavedBuild: boolean;
    loading: boolean;
    error?: ReactNode;
    beforeTable?: ReactNode;
}) {
    const { userTeamKey } = league;
    const ranked = withLeagueTeams(league, season?.coverage === 'unavailable' ? undefined : season);
    const yourTeam = ranked.teams.find((team) => team.teamKey === userTeamKey);
    const yourRanks = new Map(
        ranked.ranks.filter(({ teamKey }) => teamKey === userTeamKey).map(({ categoryId, rank }) => [categoryId, rank])
    );
    const percentiles = categoryRankPercentiles(ranked.ranks);
    // Use the returned league size for the historical bottom-half cutoff.
    const midpoint = Math.ceil((season?.teams.length ?? 0) / 2);
    const [target] = ranked.categories
        .flatMap(({ id, key, label }) => {
            if (!hasSavedBuild || !key) return [];

            const rank = yourRanks.get(id);
            const comparison = percentiles.get(id)?.get(userTeamKey);
            const weight = yahooBuildWeight(profile, key);
            if (
                !comparison ||
                comparison.comparableTeams < 2 ||
                rank === undefined ||
                rank <= midpoint ||
                weight <= 0
            ) {
                return [];
            }

            return [{ label, rank, weight }];
        })
        .sort((left, right) => right.rank - left.rank || right.weight - left.weight);

    let notice = error;
    if (loading)
        notice = (
            <p role='status' className='m-0'>
                Loading Yahoo results…
            </p>
        );
    if (season?.coverage === 'unavailable') {
        notice = (
            <p role='status' className='m-0'>
                Yahoo hasn’t reported season totals for this league.
            </p>
        );
    } else if (season?.coverage === 'partial' && !error) {
        notice = (
            <p role='status' className='m-0'>
                Yahoo hasn’t reported all totals yet.
            </p>
        );
    }

    return (
        <>
            <section aria-labelledby='season-title' className='min-w-0'>
                <h3 id='season-title' className='panel-title mb-3'>
                    Season rankings{week && ` through Week ${week}`}
                </h3>
                <p className='mt-0 mb-2 text-sm text-muted-foreground'>
                    Based on the stats your fantasy team has accumulated in Yahoo, including contributions from former
                    players.
                </p>
                <LeagueStatus>{notice}</LeagueStatus>
                <div className='my-3 grid gap-3'>
                    {!loading && !error && season && season.coverage !== 'unavailable' && target && (
                        <dl className='panel-surface panel-inset m-0 py-3'>
                            <dt className='text-sm text-muted-foreground'>Lowest season rank in your build</dt>
                            <dd className='m-0 flex flex-wrap items-baseline gap-x-2 text-sm tabular-nums'>
                                <strong className='text-lg'>{target.label}</strong>
                                {ordinal(target.rank)}
                            </dd>
                        </dl>
                    )}
                    {beforeTable}
                </div>
                <Table
                    aria-busy={loading}
                    containerLabel='Your season category ranks'
                    containerClassName='panel-surface'
                    className='table-fixed'
                >
                    <TableHeader className='bg-muted'>
                        <TableRow>
                            <TableHead scope='col'>Category</TableHead>
                            <TableHead scope='col' className={cn(statCell, wrappingHeading)}>
                                Season total
                            </TableHead>
                            <TableHead scope='col' className={cn(statCell, wrappingHeading)}>
                                League rank
                            </TableHead>
                        </TableRow>
                    </TableHeader>
                    <TableBody>
                        {orderedLeagueCategories(ranked.categories).map((category) => {
                            const value = yourTeam?.values[category.id];
                            const total = value == null ? <MissingResult /> : statValue(category, value);
                            const rank = yourRanks.get(category.id);
                            const comparison = percentiles.get(category.id)?.get(userTeamKey);
                            const rankLabel = rank !== undefined && comparison ? ordinal(rank) : <MissingResult />;
                            // Match the league heatmap's tie treatment. A lone measurement has no comparison to shade.
                            const rankPercentile =
                                comparison && comparison.comparableTeams >= 2 ? comparison.percentile : undefined;

                            return (
                                <TableRow key={category.id}>
                                    <TableHead scope='row' className='py-2 text-sm whitespace-normal wrap-anywhere'>
                                        {category.label}
                                        {hasSavedBuild && (
                                            <span className='block font-normal text-muted-foreground'>
                                                {savedPriority(category, profile)}
                                            </span>
                                        )}
                                    </TableHead>
                                    <TableCell className={statCell}>{loading ? <StatPlaceholder /> : total}</TableCell>
                                    <TableCell
                                        className={cn(statCell, wrappingHeading)}
                                        style={rankBackground(rankPercentile)}
                                    >
                                        {loading ? <StatPlaceholder /> : rankLabel}
                                    </TableCell>
                                </TableRow>
                            );
                        })}
                    </TableBody>
                </Table>
            </section>

            <LeagueRankHeatmap
                ranked={ranked}
                profile={hasSavedBuild ? profile : null}
                userTeamKey={userTeamKey}
                title='All teams’ season totals'
                label='All teams’ season category totals'
                loading={loading}
            />
        </>
    );
}
