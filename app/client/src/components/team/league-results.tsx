import { LeagueStatus, StatPlaceholder } from '@/components/team/league-loading';
import { categoryBuildPriority, priorityLabels } from '@/components/team/roster-insights';
import { matchupMargin, shortDate, statValue } from '@/lib/format-stats';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import {
    archetypeLabel,
    categoryRankPercentiles,
    compareMatchupCategories,
    compareYahooMatchupGaps,
    ordinal,
    yahooBuildWeight
} from '@draft-duck/core';
import type {
    DraftProfile,
    YahooCategory,
    YahooLeague,
    YahooMatchup,
    YahooMatchupResult,
    YahooRoster,
    YahooRosterBuild,
    YahooSeason,
    YahooTeamStats
} from '@draft-duck/core';
import { cn } from 'cn';
import { Fragment, useId } from 'react';
import type { ReactNode } from 'react';

const statCell = 'text-right text-sm tabular-nums';
const wrappingHeading = 'whitespace-normal max-md:py-1';

function TeamName({ name, isYours }: { name: string; isYours?: boolean }) {
    return (
        <span className='whitespace-normal wrap-anywhere'>
            {name}
            {isYours && ' (you)'}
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
                                    className='min-h-11 list-inside cursor-pointer wrap-anywhere py-2.5 font-medium'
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

function savedPriority(category: YahooCategory, profile: DraftProfile) {
    if (!category.key || !profile.enabledCats.includes(category.key)) return 'Outside build';

    return priorityLabels[profile.stances[category.key] ?? 'neutral'];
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
    profile,
    hasSavedBuild,
    loading,
    error,
    beforeTable
}: {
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
                <p className='mt-0 mb-2 text-sm text-muted-foreground'>
                    Yahoo credited season results · Ranks count teams with available totals.
                </p>
                <LeagueStatus>{notice}</LeagueStatus>
                <div className='my-3 grid gap-3'>
                    {!loading && !error && season && season.coverage !== 'unavailable' && target && (
                        <dl className='panel-surface panel-inset m-0 py-3'>
                            <dt className='text-sm text-muted-foreground'>Lowest season rank in your saved build</dt>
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
                            const rankLabel = rank !== undefined && comparison ? ordinal(rank) : 'Unavailable';
                            // Match the league heatmap's tie treatment. A lone measurement has no comparison to shade.
                            const rankPercentile =
                                comparison && comparison.comparableTeams >= 2 ? comparison.percentile : undefined;

                            return (
                                <TableRow key={category.id}>
                                    <TableHead scope='row' className={cn('text-sm', wrappingHeading)}>
                                        {category.label}
                                        {hasSavedBuild && (
                                            <span className='block font-normal text-muted-foreground'>
                                                {savedPriority(category, profile)}
                                            </span>
                                        )}
                                    </TableHead>
                                    <TableCell className={statCell}>
                                        {loading ? (
                                            <StatPlaceholder />
                                        ) : (
                                            statValue(category, yourTeam?.values[category.id])
                                        )}
                                    </TableCell>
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
    profile,
    userTeamKey,
    title,
    label,
    notice,
    loading = false,
    basis = 'credited'
}: {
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
                    {basis === 'weekly' ? 'Yahoo credited results for this week.' : 'Yahoo credited season results.'}{' '}
                    Ranks count teams with available totals.{profile && ' Category headers show your saved priorities.'}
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

    if (!loading && (!weeklyRanks || weeklyRanks.coverage === 'unavailable' || week == null)) {
        notice = 'Yahoo league-wide matchup totals are unavailable for this week.';
    } else if (weeklyRanks && (weeklyRanks.coverage === 'partial' || ranked.teams.length > weeklyRanks.teams.length)) {
        notice = 'Some Yahoo credited totals are unavailable.';
    }

    return (
        <LeagueRankHeatmap
            ranked={ranked}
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

const leadingCell = `${statCell} bg-[var(--heat-good)] font-semibold`;

type MatchupGap = ReturnType<typeof compareYahooMatchupGaps>[number];

const gapLabels = {
    'close-deficit': 'Close deficit',
    'large-deficit': 'Large deficit',
    'narrow-lead': 'Narrow lead',
    'wide-lead': 'Wide lead'
};

function WeeklyGapSummary({ gaps, leagueSize }: { gaps: MatchupGap[]; leagueSize: number }) {
    const measured = gaps
        .flatMap((gap) => (gap.rangeShare === null ? [] : [{ ...gap, rangeShare: gap.rangeShare }]))
        .sort((left, right) => left.rangeShare - right.rangeShare);
    const groups = [
        {
            title: 'Close deficits',
            tone: 'bg-[var(--heat-bad)]',
            rows: measured.filter(({ band }) => band === 'close-deficit')
        },
        {
            title: 'Narrow leads',
            tone: 'bg-[var(--heat-good)]',
            rows: measured.filter(({ band }) => band === 'narrow-lead')
        }
    ];
    const detailRows = measured.filter(({ outcome, band }) => outcome === 'behind' || band === 'narrow-lead');

    return (
        <section aria-labelledby='weekly-gaps-title' className='panel-surface panel-inset grid gap-2 py-3 text-sm'>
            <h4 id='weekly-gaps-title' className='panel-title'>
                Weekly gaps
            </h4>
            <p className='m-0 text-sm text-muted-foreground'>
                We compare each gap with the difference between this week’s highest and lowest team totals.
            </p>
            {measured.length > 0 && (
                <div className='grid grid-cols-2 gap-2'>
                    {groups.map(({ title, tone, rows }) => (
                        <div key={title} className='rounded-md bg-muted px-2 py-2 sm:px-3'>
                            <h5 className='m-0 text-sm font-semibold'>{title}</h5>
                            {rows.length > 0 ? (
                                <ul className='m-0 mt-1 flex list-none flex-wrap gap-1.5 p-0'>
                                    {rows.map(({ category, margin }) => (
                                        <li
                                            key={category.id}
                                            className={cn('rounded-sm px-1.5 py-0.5 tabular-nums', tone)}
                                        >
                                            <strong>{category.label}</strong> · {matchupMargin(category, margin)}
                                        </li>
                                    ))}
                                </ul>
                            ) : (
                                <p className='m-0 mt-1 text-sm text-muted-foreground'>None found</p>
                            )}
                        </div>
                    ))}
                </div>
            )}
            {measured.length === 0 && (
                <p className='m-0 text-sm'>A close-gap comparison is unavailable for this week.</p>
            )}
            <details className='border-t border-border'>
                <summary className='min-h-11 cursor-pointer py-3 font-medium'>How we compare weekly gaps</summary>
                <p className='m-0 mb-2 text-sm text-muted-foreground'>
                    Each comparison needs at least four teams, including both teams in your matchup. A gap up to a
                    quarter of the spread is close or narrow. Half or more is large or wide. These labels describe the
                    score so far.
                </p>
                {detailRows.length > 0 && (
                    <dl className='m-0 divide-y divide-border'>
                        {detailRows.map(({ category, rangeShare, measuredTeams }) => (
                            <div key={category.id} className='flex flex-wrap justify-between gap-x-3 py-1'>
                                <dt>{category.label}</dt>
                                <dd className='m-0 text-muted-foreground tabular-nums'>
                                    {Math.round(rangeShare * 100)}% of spread
                                    {measuredTeams < leagueSize && ` · ${measuredTeams} of ${leagueSize} teams`}
                                </dd>
                            </div>
                        ))}
                    </dl>
                )}
            </details>
        </section>
    );
}

/** Display the Yahoo scoreboard from the manager’s side of the current pairing. */
export function LeagueMatchup({
    matchup,
    league,
    profile,
    hasSavedBuild,
    closestPreset,
    loading,
    error,
    beforeTable
}: {
    matchup?: YahooMatchup;
    league: YahooLeague;
    profile: DraftProfile;
    hasSavedBuild: boolean;
    closestPreset?: { label: string; profile: DraftProfile };
    loading: boolean;
    error?: ReactNode;
    beforeTable?: ReactNode;
}) {
    const categoryLabelId = useId();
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
    const gaps = matchup ? compareYahooMatchupGaps(matchup, userTeamKey) : [];
    const gapsByCategory = new Map(gaps.map((gap) => [gap.category.id, gap]));
    const hasScore = score.ahead + score.behind + score.tied > 0;
    const buildNames = [];
    if (hasSavedBuild) buildNames.push(`Saved build · ${archetypeLabel(profile.archetypeId) ?? 'Custom build'}`);
    if (closestPreset) buildNames.push(`Closest preset · ${closestPreset.label}`);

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
            <header className='mb-3 flex items-center justify-between gap-x-2 py-1'>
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
                        <span className='text-sm text-muted-foreground' aria-hidden='true'>
                            W–L–T
                        </span>
                    </div>
                )}
                {loading && <StatPlaceholder className='self-center w-32' />}
            </header>
            <LeagueStatus>{notice}</LeagueStatus>
            <div className='my-3 grid gap-3'>
                {hasScore && !unavailable && !loading && !error && (
                    <WeeklyGapSummary gaps={gaps} leagueSize={league.teams.length} />
                )}
                {beforeTable}
            </div>
            <Table
                aria-busy={loading}
                containerLabel='Yahoo current matchup results'
                containerClassName='panel-surface'
                className='table-fixed'
            >
                {!loading && buildNames.length > 0 && categories.some(({ key }) => key) && (
                    <caption className='caption-top border-b border-border px-3 py-2 text-left text-sm text-muted-foreground'>
                        <span className='flex flex-wrap gap-x-4 gap-y-1'>
                            {buildNames.map((label) => (
                                <span key={label}>{label}</span>
                            ))}
                        </span>
                    </caption>
                )}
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
                        const gap = gapsByCategory.get(category.id);
                        const labelId = `${categoryLabelId}-${category.id}`;
                        return (
                            <Fragment key={category.id}>
                                <TableRow>
                                    <TableHead scope='row' className={cn('text-sm', wrappingHeading)}>
                                        <span id={labelId}>{category.label}</span>
                                        {!loading && (
                                            <>
                                                <span className='block font-normal text-muted-foreground'>
                                                    {matchupMargin(category, gap?.margin ?? null)}
                                                </span>
                                                {gap?.band && (
                                                    <span className='block font-semibold'>{gapLabels[gap.band]}</span>
                                                )}
                                                {gap?.rangeShare === null &&
                                                    gap.margin !== null &&
                                                    gap.margin !== 0 &&
                                                    category.key && (
                                                        <span className='block font-normal text-muted-foreground'>
                                                            Relative gap unavailable
                                                        </span>
                                                    )}
                                            </>
                                        )}
                                    </TableHead>
                                    <TableCell className={outcome === 'ahead' ? leadingCell : statCell}>
                                        {loading ? (
                                            <StatPlaceholder />
                                        ) : (
                                            statValue(category, yourTeam?.values[category.id])
                                        )}
                                        {outcome === 'ahead' && <span className='sr-only'> Leading</span>}
                                    </TableCell>
                                    <TableCell className={outcome === 'behind' ? leadingCell : statCell}>
                                        {loading ? (
                                            <StatPlaceholder />
                                        ) : (
                                            statValue(category, opponent?.values[category.id])
                                        )}
                                        {outcome === 'behind' && <span className='sr-only'> Leading</span>}
                                    </TableCell>
                                </TableRow>
                                {!loading && category.key && buildNames.length > 0 && (
                                    <TableRow>
                                        <TableCell
                                            colSpan={3}
                                            className='bg-muted/50 py-1 text-sm whitespace-normal text-muted-foreground'
                                        >
                                            <div
                                                role='group'
                                                aria-labelledby={labelId}
                                                className='flex flex-wrap gap-x-4 gap-y-1'
                                            >
                                                {hasSavedBuild && (
                                                    <span>
                                                        Saved · {categoryBuildPriority(category, profile).label}
                                                    </span>
                                                )}
                                                {closestPreset && (
                                                    <span>
                                                        Closest ·{' '}
                                                        {categoryBuildPriority(category, closestPreset.profile).label}
                                                    </span>
                                                )}
                                            </div>
                                        </TableCell>
                                    </TableRow>
                                )}
                            </Fragment>
                        );
                    })}
                </TableBody>
            </Table>
        </section>
    );
}
