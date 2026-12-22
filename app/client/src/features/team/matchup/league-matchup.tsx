import { orderedLeagueCategories } from '@/shared/categories/category-order';
import { LeagueStatus, StatPlaceholder } from '@/features/team/workspace/league-loading';
import { matchupInsight, signedGap, shortDate, statValue } from '@/shared/formatting/format-stats';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/shared/ui/table';
import { compareYahooMatchupGaps } from '@draft-duck/core';
import type { DraftProfile, YahooLeague, YahooMatchup } from '@draft-duck/core';
import { Button } from '@/shared/ui/button';
import { ArrowRight } from 'lucide-react';
import type { ReactNode } from 'react';
import { MissingResult, statCell, countCategoryOutcomes, withLeagueTeams } from '../workspace/result-table';
import { LeagueRankHeatmap } from '../workspace/rank-heatmap';

/** Reuse the season heatmap for all credited totals from the selected scoreboard. */
export function LeagueWeek({
    matchup,
    league,
    profile,
    loading
}: {
    matchup?: YahooMatchup;
    profile: DraftProfile | null;
    league: YahooLeague;
    loading: boolean;
}) {
    const weeklyRanks = matchup?.weeklyRanks;
    const ranked = withLeagueTeams(league, weeklyRanks);
    const week = matchup?.week;
    let notice: string | undefined;

    // A scheduled pairing before scoring starts already has a notice in the matchup table.
    const awaitingStats =
        matchup?.teams.length === 2 && matchup.coverage === 'unavailable' && weeklyRanks?.coverage === 'unavailable';

    if (!loading && !awaitingStats && (!weeklyRanks || weeklyRanks.coverage === 'unavailable' || week == null)) {
        notice = 'Yahoo league-wide matchup totals are unavailable for this week.';
    } else if (
        !awaitingStats &&
        weeklyRanks &&
        (weeklyRanks.coverage === 'partial' || ranked.teams.length > weeklyRanks.teams.length)
    ) {
        notice = 'Yahoo hasn’t reported all totals yet.';
    }

    return (
        <LeagueRankHeatmap
            ranked={ranked}
            pairing={matchup}
            profile={profile}
            userTeamKey={league.userTeamKey}
            title={week == null ? 'Weekly league ranks' : `Week ${week} league ranks`}
            label='All teams’ weekly category totals'
            notice={notice}
            loading={loading}
            basis='weekly'
        />
    );
}

const leadingCell = `${statCell} font-semibold`;

type MatchupGap = ReturnType<typeof compareYahooMatchupGaps>[number];

function WeeklyGapHelp({ gaps, leagueSize }: { gaps: MatchupGap[]; leagueSize: number }) {
    const measured = gaps
        .flatMap((gap) => (gap.rangeShare === null ? [] : [{ ...gap, rangeShare: gap.rangeShare }]))
        .sort((left, right) => left.rangeShare - right.rangeShare);

    return (
        <details className='mt-2 text-sm'>
            <summary className='min-h-11 cursor-pointer py-3 font-medium'>How we compare weekly gaps</summary>
            <p className='m-0 mb-2 text-muted-foreground'>
                Bold text marks the leading team. We compare each gap with the difference between the highest and lowest
                totals in your league that week. Green shows a lead and rose shows a deficit. Stronger colors mean
                larger gaps.
            </p>
            <p className='m-0 mb-2 text-muted-foreground'>
                A gap above 25% is moderate, 50% or more is large, and 75% or more is huge. We need totals from at least
                four teams, including both teams in your matchup. Ties and gaps we can’t measure stay unshaded.
            </p>
            {measured.length > 0 && (
                <dl className='m-0 divide-y divide-border'>
                    {measured.map(({ category, rangeShare, measuredTeams }) => (
                        <div key={category.id} className='flex flex-wrap justify-between gap-x-3 py-1'>
                            <dt>{category.label}</dt>
                            <dd className='m-0 text-muted-foreground tabular-nums'>
                                {Math.round(rangeShare * 100)}% of spread
                                {measuredTeams < leagueSize && ` (${measuredTeams} of ${leagueSize} teams)`}
                            </dd>
                        </div>
                    ))}
                </dl>
            )}
        </details>
    );
}

type RecordLine = { wins: number; losses: number; ties: number };
function recordLabel({ wins, losses, ties }: RecordLine) {
    return [wins, losses, ...(ties ? [ties] : [])].join('-');
}

/** Display the selected scoreboard from the manager’s side. */
export function LeagueMatchup({
    series,
    seriesError,
    matchup,
    league,
    onViewStrategy,
    loading,
    error,
    beforeTable
}: {
    matchup?: YahooMatchup;
    league: YahooLeague;
    series?: { meetings: RecordLine; categories: RecordLine } | null;
    seriesError?: boolean;
    onViewStrategy: () => void;
    loading: boolean;
    error?: ReactNode;
    beforeTable?: ReactNode;
}) {
    const { userTeamKey } = league;
    const yourTeam = matchup?.teams.find((team) => team.teamKey === userTeamKey);
    const opponent = matchup?.teams.find((team) => team.teamKey !== userTeamKey);
    const yourName = yourTeam?.name ?? league.teams.find((team) => team.teamKey === userTeamKey)?.name ?? 'Your team';
    const unavailable = matchup?.coverage === 'unavailable' || !yourTeam || !opponent;

    function result(category: YahooLeague['categories'][number], value: number | null | undefined) {
        if (loading) return <StatPlaceholder />;
        if (value == null) return <MissingResult />;
        return statValue(category, value);
    }

    const startsOn = shortDate(matchup?.startsOn ?? null);
    const endsOn = shortDate(matchup?.endsOn ?? null);
    const week = matchup?.week == null ? null : `Week ${matchup.week}`;
    const period = [week, [startsOn, endsOn].filter(Boolean).join(' – ')].filter(Boolean).join(', ');
    const categories = matchup?.categories ?? league.categories;
    const outcomes = new Map(matchup?.results.map(({ categoryId, outcome }) => [categoryId, outcome]));
    const score = countCategoryOutcomes(categories.map(({ id }) => outcomes.get(id) ?? 'unavailable'));
    const gaps = matchup ? compareYahooMatchupGaps(matchup, userTeamKey) : [];
    const gapsByCategory = new Map(gaps.map((gap) => [gap.category.id, gap]));
    const hasScore = score.ahead + score.behind + score.tied > 0;
    let notice = error;

    if (loading) {
        notice = (
            <p role='status' className='m-0'>
                Loading Yahoo results…
            </p>
        );
    } else if (!error && (!yourTeam || !opponent)) {
        notice = (
            <p role='status' className='m-0'>
                Yahoo’s matchup results are unavailable for this league.
            </p>
        );
    } else if (!error && !hasScore) {
        notice = (
            <p role='status' className='m-0'>
                No categories have comparable results yet.
            </p>
        );
    } else if (!error && score.unavailable > 0) {
        notice = (
            <p role='status' className='m-0'>
                Yahoo results are unavailable for {score.unavailable} categories.
            </p>
        );
    }

    return (
        <section aria-labelledby='matchup-title' className='min-w-0'>
            <header className='mb-3 flex items-center justify-between gap-x-2 py-1'>
                <div className='min-w-0'>
                    <h3 id='matchup-title' className='panel-title'>
                        Matchup
                    </h3>
                    {opponent && (
                        <p className='mt-1 mb-0 flex gap-1'>
                            <span className='truncate' title={yourName}>
                                {yourName}
                            </span>
                            <span className='shrink-0'>vs.</span>
                            <span className='truncate' title={opponent.name}>
                                {opponent.name}
                            </span>
                        </p>
                    )}
                    <p className='mt-1 mb-0 min-h-5 text-sm text-muted-foreground'>
                        {loading ? <StatPlaceholder className='w-24' /> : period}
                    </p>
                </div>
                {hasScore && !unavailable && (
                    <div className='grid shrink-0 gap-1 text-right'>
                        <strong className='text-3xl leading-none font-semibold tracking-tight tabular-nums'>
                            <span aria-hidden='true'>
                                {score.ahead}–{score.behind}–{score.tied}
                            </span>
                            <span className='sr-only'>
                                Category score: {score.ahead} wins, {score.behind} losses, {score.tied} ties
                            </span>
                        </strong>
                        <span className='text-sm text-muted-foreground' aria-hidden='true'>
                            W–L–T
                        </span>
                    </div>
                )}
                {loading && <StatPlaceholder className='self-center w-32' />}
            </header>
            {series && (
                <div className='mb-3 text-sm tabular-nums'>
                    <strong>Season series {recordLabel(series.meetings)}</strong>
                    <div className='text-muted-foreground'>Categories {recordLabel(series.categories)}</div>
                </div>
            )}
            {(seriesError || series === null) && <p role='status'>Couldn’t verify earlier meetings.</p>}
            <LeagueStatus>{notice}</LeagueStatus>
            {beforeTable && <div className='my-3 grid gap-3'>{beforeTable}</div>}
            <Table
                aria-busy={loading}
                containerLabel='Yahoo matchup results'
                containerClassName='panel-surface'
                className='min-w-[20rem] table-fixed text-sm [&_td]:px-1 [&_th]:px-1 min-[23rem]:[&_td]:px-2 min-[23rem]:[&_th]:px-2 sm:[&_td]:px-3 sm:[&_th]:px-3'
            >
                <colgroup>
                    <col className='w-1/4' />
                    <col className='w-1/5' />
                    <col className='w-1/5' />
                    <col />
                </colgroup>
                <TableHeader className='bg-muted'>
                    <TableRow>
                        <TableHead scope='col' className='sticky left-0 bg-muted'>
                            Category
                        </TableHead>
                        <TableHead scope='col' className={statCell}>
                            You
                        </TableHead>
                        <TableHead scope='col' className={statCell}>
                            Them
                        </TableHead>
                        <TableHead scope='col'>Gap</TableHead>
                    </TableRow>
                </TableHeader>
                <TableBody>
                    {orderedLeagueCategories(categories).map((category) => {
                        const outcome = loading || unavailable ? undefined : outcomes.get(category.id);
                        const gap = gapsByCategory.get(category.id);
                        const insight = matchupInsight(outcome, gap?.rangeShare);
                        const margin = gap?.margin == null ? <MissingResult /> : signedGap(category, gap.margin);

                        return (
                            <TableRow key={category.id}>
                                <TableHead
                                    scope='row'
                                    className='sticky left-0 bg-card py-2 whitespace-normal wrap-anywhere'
                                >
                                    {category.label}
                                </TableHead>
                                <TableCell className={outcome === 'ahead' ? leadingCell : statCell}>
                                    {result(category, yourTeam?.values[category.id])}
                                    {outcome === 'ahead' && <span className='sr-only'> Leading</span>}
                                </TableCell>
                                <TableCell className={outcome === 'behind' ? leadingCell : statCell}>
                                    {result(category, opponent?.values[category.id])}
                                    {outcome === 'behind' && <span className='sr-only'> Leading</span>}
                                </TableCell>

                                <TableCell
                                    className='whitespace-normal wrap-anywhere tabular-nums'
                                    style={{ backgroundColor: insight?.backgroundColor }}
                                >
                                    {loading ? (
                                        <StatPlaceholder />
                                    ) : (
                                        <>
                                            {insight && <strong className='block'>{insight.label}</strong>}
                                            {margin}
                                        </>
                                    )}
                                </TableCell>
                            </TableRow>
                        );
                    })}
                </TableBody>
            </Table>
            {hasScore && !unavailable && !loading && !error && (
                <>
                    <p className='mt-2 mb-0 text-sm text-muted-foreground'>
                        Positive gaps favor you, including fewer turnovers. Shooting gaps show percentage points.
                    </p>
                    <WeeklyGapHelp gaps={gaps} leagueSize={league.teams.length} />
                </>
            )}
            <Button type='button' className='mt-2' onClick={onViewStrategy}>
                View roster rankings <ArrowRight className='size-4' aria-hidden='true' />
            </Button>
        </section>
    );
}
