import { LeagueStatus, StatPlaceholder } from '@/components/team/league-loading';
import { Button } from '@/components/ui/button';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { categoryRankPercentiles, compareMatchupCategories, ordinal } from '@draft-duck/core';
import type {
    YahooAnalysisView,
    YahooCategory,
    YahooCategoryChange,
    YahooLeague,
    YahooMatchup,
    YahooMatchupResult,
    YahooRecommendations,
    YahooRoster,
    YahooRosterBuild,
    YahooSeason,
    YahooTeamStats
} from '@draft-duck/core';
import { cn } from 'cn';
import { useId } from 'react';
import type { ReactNode } from 'react';

// Format only at render time so comparisons and rank shading use the original values.
const statPrecision = { maximumFractionDigits: 1, roundingMode: 'trunc' } as const;
const statFormat = new Intl.NumberFormat(undefined, statPrecision);
const percentFormat = new Intl.NumberFormat(undefined, { ...statPrecision, style: 'percent' });
const deltaFormat = new Intl.NumberFormat(undefined, { ...statPrecision, signDisplay: 'exceptZero' });
const dateFormat = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', timeZone: 'UTC' });
const statCell = 'text-right text-sm tabular-nums';
const wrappingHeading = 'whitespace-normal max-md:py-1';

function isPercent(category?: YahooCategory) {
    return category?.key === 'fgPct' || category?.key === 'ftPct' || category?.label.includes('%') === true;
}

function statValue(category: YahooCategory, value: number | null | undefined) {
    if (value == null) return 'Unavailable';
    return isPercent(category) ? percentFormat.format(value) : statFormat.format(value);
}

function shortDate(date: string | null) {
    if (!date) return null;
    const parsed = new Date(date);
    return Number.isNaN(parsed.getTime()) ? null : dateFormat.format(parsed);
}

function TeamName({ name, isYours }: { name: string; isYours?: boolean }) {
    return (
        <span className='inline-flex max-w-full gap-1 max-md:items-baseline max-md:align-middle md:inline md:wrap-anywhere md:whitespace-normal'>
            <span className='max-md:truncate'>{name}</span>
            {isYours && <span className='shrink-0 whitespace-nowrap'> (you)</span>}
        </span>
    );
}

function Roster({ team }: { team: YahooRoster }) {
    if (team.players.length === 0) {
        return <p className='text-muted-foreground'>No players on this roster.</p>;
    }

    return (
        <Table containerLabel={`${team.name} roster`} className='table-fixed'>
            <colgroup>
                <col />
                <col className='w-16' />
                <col className='w-32 sm:w-48' />
            </colgroup>
            <TableHeader className='bg-muted'>
                <TableRow>
                    <TableHead scope='col'>Player</TableHead>
                    <TableHead scope='col'>Slot</TableHead>
                    <TableHead scope='col' className={wrappingHeading}>
                        Eligible positions
                    </TableHead>
                </TableRow>
            </TableHeader>
            <TableBody>
                {team.players.map((player) => (
                    <TableRow key={player.playerKey}>
                        <TableHead scope='row' className='h-auto py-2 font-medium whitespace-normal wrap-anywhere'>
                            {player.name}
                        </TableHead>
                        <TableCell className='whitespace-normal wrap-anywhere'>{player.position ?? '—'}</TableCell>
                        <TableCell className='whitespace-normal wrap-anywhere'>
                            {player.eligiblePositions.join(', ') || '—'}
                        </TableCell>
                    </TableRow>
                ))}
            </TableBody>
        </Table>
    );
}

/** Put the selected roster workspace before the other teams and league settings. */
export function LeagueRosters({ league, children }: { league: YahooLeague; children: ReactNode }) {
    const otherTeams = league.teams.filter((team) => team.teamKey !== league.userTeamKey);

    return (
        <div className='grid min-w-0 grid-cols-1 gap-6'>
            {children}

            {otherTeams.length > 0 && (
                <section aria-labelledby='league-rosters-title'>
                    <h3 id='league-rosters-title' className='panel-title mb-2'>
                        Other league rosters
                    </h3>
                    <div className='panel-surface divide-y divide-border'>
                        {otherTeams.map((team) => (
                            <details key={team.teamKey} className='panel-inset'>
                                <summary
                                    className='min-h-11 list-inside cursor-pointer truncate py-2.5 font-medium'
                                    title={team.name}
                                >
                                    {team.name}
                                </summary>
                                <div className='pb-3'>
                                    <Roster team={team} />
                                </div>
                            </details>
                        ))}
                    </div>
                </section>
            )}

            <section aria-labelledby='league-settings-title' className='md:panel-surface md:panel-inset md:py-4'>
                <h3 id='league-settings-title' className='panel-title mb-2'>
                    League settings
                </h3>
                <dl className='m-0 grid gap-3 text-sm'>
                    <div>
                        <dt className='font-medium'>Scoring categories</dt>
                        <dd className='m-0 text-muted-foreground'>
                            {league.categories.map((category) => category.label).join(', ') || 'Unavailable'}
                        </dd>
                    </div>
                    <div>
                        <dt className='font-medium'>Roster slots</dt>
                        <dd className='m-0 text-muted-foreground'>
                            {league.rosterPositions.map(({ position, count }) => `${count} ${position}`).join(', ') ||
                                'Unavailable'}
                        </dd>
                    </div>
                </dl>
            </section>
        </div>
    );
}

function rankBackground(percentile: number | undefined) {
    if (percentile === undefined) return undefined;

    const distance = Math.abs(percentile - 50) * 2;
    const color = percentile > 50 ? 'var(--heat-good)' : 'var(--heat-bad)';
    return { backgroundColor: `color-mix(in oklch, var(--muted), ${color} ${distance}%)` };
}

/** Show the manager's category positions followed by every Yahoo team total. */
export function LeagueSeason({
    season,
    league,
    loading,
    error,
    beforeTable
}: {
    season?: YahooSeason;
    league: YahooLeague;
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
                Yahoo credited season totals are unavailable for this league.
            </p>
        );
    } else if (season?.coverage === 'partial' && !error) {
        notice = (
            <p role='status' className='m-0'>
                Some Yahoo credited totals are unavailable.
            </p>
        );
    }

    return (
        <>
            <section aria-labelledby='season-title' className='min-w-0'>
                <h3 id='season-title' className='panel-title mb-3'>
                    Season category ranks
                </h3>
                <LeagueStatus>{notice}</LeagueStatus>
                {beforeTable}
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
                                Yahoo total
                            </TableHead>
                            <TableHead scope='col' className={cn(statCell, wrappingHeading)}>
                                League rank
                            </TableHead>
                        </TableRow>
                    </TableHeader>
                    <TableBody>
                        {ranked.categories.map((category) => {
                            const rank = yourRanks.get(category.id);
                            const comparison = percentiles.get(category.id)?.get(userTeamKey);
                            // Match the league heatmap's tie treatment. A lone measurement has no comparison to shade.
                            const rankPercentile =
                                comparison && comparison.comparableTeams >= 2 ? comparison.percentile : undefined;

                            return (
                                <TableRow key={category.id}>
                                    <TableHead scope='row' className={cn('text-sm', wrappingHeading)}>
                                        {category.label}
                                    </TableHead>
                                    <TableCell className={statCell}>
                                        {loading ? (
                                            <StatPlaceholder />
                                        ) : (
                                            statValue(category, yourTeam?.values[category.id])
                                        )}
                                    </TableCell>
                                    <TableCell className={statCell} style={rankBackground(rankPercentile)}>
                                        {loading ? <StatPlaceholder /> : (rank ?? 'Unavailable')}
                                    </TableCell>
                                </TableRow>
                            );
                        })}
                    </TableBody>
                </Table>
            </section>

            <LeagueRankHeatmap
                ranked={ranked}
                userTeamKey={userTeamKey}
                title='All teams’ Yahoo totals and ranks'
                label='All teams’ season category totals'
                loading={loading}
            />
        </>
    );
}

function countCategoryOutcomes(outcomes: YahooMatchupResult['outcome'][]) {
    const score = { ahead: 0, behind: 0, tied: 0, unavailable: 0 };
    for (const outcome of outcomes) score[outcome]++;
    return score;
}

function TeamComparisonScore({
    categories,
    yourTeam,
    opponent
}: {
    categories: YahooCategory[];
    yourTeam: YahooTeamStats;
    opponent: YahooTeamStats;
}) {
    // Score each opponent against the manager using the totals for this heatmap's period.
    const results = compareMatchupCategories(categories, [yourTeam, opponent], yourTeam.teamKey);
    const { ahead, behind, tied, unavailable } = countCategoryOutcomes(results.map(({ outcome }) => outcome));
    if (ahead + behind + tied === 0) return null;

    const record = tied ? `${ahead}–${behind}–${tied}` : `${ahead}–${behind}`;

    return (
        <span className='block text-xs font-normal text-muted-foreground tabular-nums'>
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
    userTeamKey,
    title,
    label,
    notice,
    loading = false,
    basis = 'credited'
}: {
    ranked: Pick<YahooSeason, 'categories' | 'ranks'> & { teams: (YahooTeamStats & { partial?: boolean })[] };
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
                    Current rosters compared using Yahoo season rates. Counting stats are averaged per player, shooting
                    percentages use combined makes and attempts, and fewer turnovers rank higher.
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
                        {ranked.categories.map((category) => (
                            <TableHead key={category.id} scope='col' className={cn(categoryCell, wrappingHeading)}>
                                {category.label}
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
                                <div className='min-h-4 text-xs leading-4 font-normal text-muted-foreground'>
                                    {isRoster && team.partial && 'Partial stats'}
                                    {!isRoster && !loading && yourTeam && team.teamKey !== userTeamKey && (
                                        <TeamComparisonScore
                                            categories={ranked.categories}
                                            yourTeam={yourTeam}
                                            opponent={team}
                                        />
                                    )}
                                </div>
                            </TableHead>
                            {ranked.categories.map((category) => {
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
                                                    <span aria-hidden='true'>—</span>
                                                    <span className='sr-only'>Unavailable</span>
                                                </>
                                            )}
                                            {!loading && value != null && statValue(category, value)}
                                        </span>
                                        <span className='block h-4 text-xs leading-4 text-muted-foreground'>
                                            {rank !== undefined && ordinal(rank)}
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
    build,
    loading
}: {
    league: Pick<YahooLeague, 'categories' | 'teams' | 'userTeamKey'>;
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
            userTeamKey={league.userTeamKey}
            title='All league rosters'
            label='All league rosters by category'
            basis='roster'
            loading={loading}
        />
    );
}

/** Supply the team rows during loading and fill in teams omitted from a Yahoo result. */
function withLeagueTeams(league: YahooLeague, season?: YahooSeason) {
    const teams = new Map<string, YahooTeamStats>();
    for (const { teamKey, name } of league.teams) teams.set(teamKey, { teamKey, name, values: {} });
    for (const team of season?.teams ?? []) teams.set(team.teamKey, team);

    return {
        categories: season?.categories ?? league.categories,
        teams: [...teams.values()],
        ranks: season?.ranks ?? []
    };
}

/** Reuse the season heatmap for all credited totals from the current scoreboard. */
export function LeagueWeek({
    matchup,
    league,
    loading
}: {
    matchup?: YahooMatchup;
    league: YahooLeague;
    loading: boolean;
}) {
    const weeklyRanks = matchup?.weeklyRanks;
    const ranked = withLeagueTeams(league, weeklyRanks);
    const week = matchup?.week;
    let notice: string | undefined;

    if (!loading && (!weeklyRanks || weeklyRanks.coverage === 'unavailable' || week == null)) {
        notice = 'Yahoo league-wide matchup totals are unavailable for this week.';
    } else if (weeklyRanks && (weeklyRanks.coverage === 'partial' || ranked.teams.length > weeklyRanks.teams.length)) {
        notice = 'Some Yahoo credited totals are unavailable.';
    }

    return (
        <LeagueRankHeatmap
            ranked={ranked}
            userTeamKey={league.userTeamKey}
            title={week == null ? 'Weekly league ranks' : `Week ${week} league ranks`}
            label='All teams’ weekly category totals'
            notice={notice}
            loading={loading}
            basis='weekly'
        />
    );
}

const leadingCell = `${statCell} bg-[var(--heat-good)] font-semibold`;

/** Display the Yahoo scoreboard from the manager’s side of the current pairing. */
export function LeagueMatchup({
    matchup,
    league,
    loading,
    error,
    beforeTable
}: {
    matchup?: YahooMatchup;
    league: YahooLeague;
    loading: boolean;
    error?: ReactNode;
    beforeTable?: ReactNode;
}) {
    const { userTeamKey } = league;
    const yourTeam = matchup?.teams.find((team) => team.teamKey === userTeamKey);
    const opponent = matchup?.teams.find((team) => team.teamKey !== userTeamKey);
    const yourName = yourTeam?.name ?? league.teams.find((team) => team.teamKey === userTeamKey)?.name ?? 'Your team';
    const unavailable = matchup?.coverage === 'unavailable' || !yourTeam || !opponent;

    const startsOn = shortDate(matchup?.startsOn ?? null);
    const endsOn = shortDate(matchup?.endsOn ?? null);
    const week = matchup?.week == null ? null : `Week ${matchup.week}`;
    const period = [week, [startsOn, endsOn].filter(Boolean).join(' – ')].filter(Boolean).join(' · ');
    const categories = matchup?.categories ?? league.categories;
    const outcomes = new Map(matchup?.results.map(({ categoryId, outcome }) => [categoryId, outcome]));
    const score = countCategoryOutcomes(categories.map(({ id }) => outcomes.get(id) ?? 'unavailable'));
    const hasScore = score.ahead + score.behind + score.tied > 0;
    let notice = error;

    if (loading) {
        notice = (
            <p role='status' className='m-0'>
                Loading Yahoo results…
            </p>
        );
    } else if (!error && unavailable) {
        notice = (
            <p role='status' className='m-0'>
                Yahoo’s current matchup results are unavailable for this league.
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
            <header className='mb-3 flex items-center justify-between gap-x-2 md:panel-surface md:panel-inset md:py-3'>
                <div className='min-w-0'>
                    <h3 id='matchup-title' className='panel-title'>
                        Matchup
                    </h3>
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
                        <span className='text-xs text-muted-foreground' aria-hidden='true'>
                            W–L–T
                        </span>
                    </div>
                )}
                {loading && <StatPlaceholder className='self-center w-32' />}
            </header>
            <LeagueStatus>{notice}</LeagueStatus>
            {beforeTable}
            <Table
                aria-busy={loading}
                containerLabel='Yahoo current matchup results'
                containerClassName='panel-surface'
                className='table-fixed'
            >
                <TableHeader className='bg-muted'>
                    <TableRow>
                        <TableHead scope='col'>Category</TableHead>
                        <TableHead scope='col' className={statCell}>
                            <TeamName name={yourName} isYours />
                        </TableHead>
                        <TableHead scope='col' className={statCell}>
                            <TeamName name={opponent?.name ?? 'Opponent'} />
                        </TableHead>
                    </TableRow>
                </TableHeader>
                <TableBody>
                    {categories.map((category) => {
                        const outcome = outcomes.get(category.id);
                        return (
                            <TableRow key={category.id}>
                                <TableHead scope='row' className={cn('text-sm', wrappingHeading)}>
                                    {category.label}
                                    {outcome === 'tied' && <span className='sr-only'> Tied</span>}
                                </TableHead>
                                <TableCell className={outcome === 'ahead' ? leadingCell : statCell}>
                                    {loading ? <StatPlaceholder /> : statValue(category, yourTeam?.values[category.id])}
                                    {outcome === 'ahead' && <span className='sr-only'> Leading</span>}
                                </TableCell>
                                <TableCell className={outcome === 'behind' ? leadingCell : statCell}>
                                    {loading ? <StatPlaceholder /> : statValue(category, opponent?.values[category.id])}
                                    {outcome === 'behind' && <span className='sr-only'> Leading</span>}
                                </TableCell>
                            </TableRow>
                        );
                    })}
                </TableBody>
            </Table>
        </section>
    );
}

function categoryChanges(changes: YahooCategoryChange[], categories: YahooCategory[]) {
    return changes
        .map(({ label, categoryId, delta }) => {
            const category = categories.find(({ id }) => id === categoryId);
            // Ratios are fractions in the API. Their differences read as percentage points.
            const change = isPercent(category) ? `${deltaFormat.format(delta * 100)} pp` : deltaFormat.format(delta);
            return `${label} (${change})`;
        })
        .join(', ');
}

const ADVICE_COVERAGE_COPY = {
    'credited-results': 'Yahoo hasn’t returned all of the category results used by your build.',
    availability: 'The Yahoo free-agent or waiver list was incomplete. Refresh advice to check again.',
    'player-stats': 'Some eligible swaps couldn’t be fully evaluated with the Yahoo player stats returned.'
} as const;

function emptyAdviceMessage(view: YahooAnalysisView, reason: YahooRecommendations['emptyReason']) {
    switch (reason) {
        case 'no-weighted-categories':
            return 'Your saved build gives no weight to this league’s supported scoring categories.';
        case 'no-targets':
            if (view === 'matchup')
                return 'There are no trailing categories with Yahoo scores that your build weights.';
            return 'None of your weighted categories with Yahoo ranks are in the bottom half of the league.';
        case 'no-drops':
            return 'Yahoo data shows no players on your roster eligible to drop and evaluate.';
        case 'no-pickups':
            return 'Yahoo returned no free agents or waiver players to evaluate.';
        case 'no-compatible-pairs':
            return 'None of the available players fit a slot Draft Duck could evaluate for a drop.';
        case 'no-positive-swaps':
            return 'None of the eligible swaps improved your build after accounting for category tradeoffs.';
        default:
            return 'No swap suggestions are available for this view.';
    }
}

/** Advice is an estimate based on the saved build and the selected category view. */
export function SwapAdvice({
    categories,
    view,
    result,
    error,
    loading,
    onRequest
}: {
    categories: YahooCategory[];
    view: YahooAnalysisView;
    result: YahooRecommendations | undefined;
    error: ReactNode;
    loading: boolean;
    onRequest: () => void;
}) {
    const noMatches = result?.recommendations.length === 0 && result.coverage !== 'unavailable';
    const coverageReasons = result?.coverageReasons ?? [];

    return (
        <section aria-labelledby='advice-title' className='my-3 min-w-0 md:panel-surface md:panel-inset md:py-4'>
            <h3 id='advice-title' className='panel-title mb-2'>
                Add/drop advice
            </h3>
            {!error && !loading && (
                <Button type='button' variant='outline' onClick={onRequest}>
                    {result ? 'Refresh advice' : 'Find add/drop options'}
                </Button>
            )}
            {loading && (
                <p className='m-0' role='status'>
                    Checking available players…
                </p>
            )}
            {error}
            {result?.coverage === 'unavailable' && (
                <p role='status'>Yahoo data is insufficient for add/drop advice in this view.</p>
            )}
            {coverageReasons.map((reason) => (
                <p key={reason} className='mt-0 text-sm text-muted-foreground' role='status'>
                    {ADVICE_COVERAGE_COPY[reason]}
                </p>
            ))}
            {result?.coverage === 'partial' && coverageReasons.length === 0 && (
                <p className='mt-0 text-sm text-muted-foreground'>
                    Some swaps couldn’t be fully evaluated with the Yahoo data returned.
                </p>
            )}
            {noMatches && <p role='status'>{emptyAdviceMessage(view, result.emptyReason)}</p>}
            {!!result?.recommendations.length && (
                <>
                    <p className='mt-0 text-sm text-muted-foreground'>
                        Estimated per-game changes for compatible roster slots. Yahoo applies acquisition limits and
                        waiver rules.
                    </p>
                    <ul className='m-0 divide-y divide-border border-y border-border'>
                        {result.recommendations.map(({ pickup, drop, improvements, tradeoffs }) => {
                            const waiverDate = shortDate(pickup.waiverDate);
                            let availability = 'Free agent';
                            if (pickup.availability === 'waiver') {
                                availability = waiverDate ? `Waivers clear ${waiverDate}` : 'On waivers';
                            }

                            return (
                                <li key={`${pickup.playerKey}:${drop.playerKey}`} className='grid list-none gap-1 py-3'>
                                    <p className='m-0'>
                                        <strong>Add {pickup.name}</strong>{' '}
                                        <span className='text-sm text-muted-foreground'>· {availability}</span>
                                    </p>
                                    <p className='m-0'>Drop {drop.name}</p>
                                    <p className='m-0 text-sm'>
                                        <strong>Improves</strong> {categoryChanges(improvements, categories)}
                                    </p>
                                    {tradeoffs.length > 0 && (
                                        <p className='m-0 text-sm text-muted-foreground'>
                                            <strong>Tradeoffs</strong> {categoryChanges(tradeoffs, categories)}
                                        </p>
                                    )}
                                </li>
                            );
                        })}
                    </ul>
                </>
            )}
        </section>
    );
}
