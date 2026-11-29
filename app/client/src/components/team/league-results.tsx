import { LinkButton } from '@/components/link-button';
import { Button } from '@/components/ui/button';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import type {
    YahooCategory,
    YahooCategoryChange,
    YahooLeague,
    YahooMatchup,
    YahooRecommendations,
    YahooRoster,
    YahooSeason
} from '@draft-duck/core';
import type { ReactNode } from 'react';

const statFormat = new Intl.NumberFormat(undefined, { maximumFractionDigits: 3 });
const percentFormat = new Intl.NumberFormat(undefined, { style: 'percent', maximumFractionDigits: 2 });
const deltaFormat = new Intl.NumberFormat(undefined, { signDisplay: 'exceptZero', maximumFractionDigits: 2 });
const dateFormat = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', timeZone: 'UTC' });
const statCell = 'text-right tabular-nums';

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

function Roster({ team }: { team: YahooRoster }) {
    if (team.players.length === 0) {
        return <p className='text-muted-foreground'>No players on this roster.</p>;
    }

    return (
        <Table containerLabel={`${team.name} roster`}>
            <TableHeader>
                <TableRow>
                    <TableHead scope='col'>Player</TableHead>
                    <TableHead scope='col'>Slot</TableHead>
                    <TableHead scope='col'>Eligible positions</TableHead>
                </TableRow>
            </TableHeader>
            <TableBody>
                {team.players.map((player) => (
                    <TableRow key={player.playerKey}>
                        <TableHead scope='row' className='h-auto py-2 font-medium'>
                            {player.name}
                        </TableHead>
                        <TableCell>{player.position ?? 'Unavailable'}</TableCell>
                        <TableCell>{player.eligiblePositions.join(', ') || 'Unavailable'}</TableCell>
                    </TableRow>
                ))}
            </TableBody>
        </Table>
    );
}

/** Keep the manager’s roster open and let other teams expand independently. */
export function LeagueRosters({ league }: { league: YahooLeague }) {
    const yourTeam = league.teams.find((team) => team.teamKey === league.userTeamKey);
    const otherTeams = league.teams.filter((team) => team.teamKey !== league.userTeamKey);

    return (
        <div className='grid gap-6 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]'>
            <section
                aria-labelledby='your-roster-title'
                className='min-w-0 rounded-xl border border-border bg-card p-4 sm:p-5'
            >
                <h3 id='your-roster-title' className='m-0 text-lg font-semibold'>
                    Your roster
                </h3>
                {yourTeam ? (
                    <>
                        <p className='mt-1 mb-3 text-muted-foreground'>{yourTeam.name}</p>
                        <Roster team={yourTeam} />
                    </>
                ) : (
                    <p className='mb-0 text-muted-foreground'>Yahoo didn’t return your roster.</p>
                )}
            </section>

            <div className='grid min-w-0 content-start gap-6'>
                {otherTeams.length > 0 && (
                    <section aria-labelledby='league-rosters-title'>
                        <h3 id='league-rosters-title' className='mt-0 mb-2 text-lg font-semibold'>
                            Other league rosters
                        </h3>
                        <div className='divide-y divide-border rounded-xl border border-border bg-card'>
                            {otherTeams.map((team) => (
                                <details key={team.teamKey} className='px-4'>
                                    <summary className='min-h-11 cursor-pointer py-2.5 font-medium'>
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

                <section aria-labelledby='league-settings-title'>
                    <h3 id='league-settings-title' className='mt-0 mb-2 text-lg font-semibold'>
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
                                {league.rosterPositions
                                    .map(({ position, count }) => `${count} ${position}`)
                                    .join(', ') || 'Unavailable'}
                            </dd>
                        </div>
                    </dl>
                </section>
            </div>
        </div>
    );
}

/** Lead with the manager's category positions and allow inspection of every Yahoo team total. */
export function LeagueSeason({ season, userTeamKey }: { season: YahooSeason; userTeamKey: string }) {
    if (season.coverage === 'unavailable') {
        return <p role='status'>Yahoo credited season totals are unavailable for this league.</p>;
    }

    const yourTeam = season.teams.find((team) => team.teamKey === userTeamKey);
    const ranks = new Map<string, Map<string, number>>();

    for (const { categoryId, teamKey, rank } of season.ranks) {
        const categoryRanks = ranks.get(categoryId) ?? new Map<string, number>();
        categoryRanks.set(teamKey, rank);
        ranks.set(categoryId, categoryRanks);
    }

    return (
        <section aria-labelledby='season-title' className='min-w-0'>
            <h3 id='season-title' className='mt-0 mb-2 text-lg font-semibold'>
                Season category ranks
            </h3>
            {season.coverage === 'partial' && (
                <p className='mt-0 text-sm text-muted-foreground' role='status'>
                    Some Yahoo credited totals are unavailable.
                </p>
            )}
            <Table
                containerLabel='Your season category ranks'
                containerClassName='rounded-xl border border-border bg-card'
            >
                <TableHeader>
                    <TableRow>
                        <TableHead scope='col'>Category</TableHead>
                        <TableHead scope='col' className={statCell}>
                            Yahoo total
                        </TableHead>
                        <TableHead scope='col' className={statCell}>
                            League rank
                        </TableHead>
                    </TableRow>
                </TableHeader>
                <TableBody>
                    {season.categories.map((category) => (
                        <TableRow key={category.id}>
                            <TableHead scope='row'>
                                {category.label}
                                {category.direction === 'lower' && (
                                    <span className='block text-xs text-muted-foreground'>Lower is better</span>
                                )}
                            </TableHead>
                            <TableCell className={statCell}>
                                {statValue(category, yourTeam?.values[category.id])}
                            </TableCell>
                            <TableCell className={statCell}>
                                {ranks.get(category.id)?.get(userTeamKey) ?? 'Unavailable'}
                            </TableCell>
                        </TableRow>
                    ))}
                </TableBody>
            </Table>

            <details className='mt-4 rounded-xl border border-border bg-card px-4'>
                <summary className='min-h-11 cursor-pointer py-2.5 font-medium'>
                    All teams’ Yahoo totals and ranks
                </summary>
                <Table containerLabel='All teams’ season category totals' containerClassName='mb-3'>
                    <TableHeader>
                        <TableRow>
                            <TableHead scope='col'>Team</TableHead>
                            {season.categories.map((category) => (
                                <TableHead key={category.id} scope='col' className={statCell}>
                                    {category.label}
                                </TableHead>
                            ))}
                        </TableRow>
                    </TableHeader>
                    <TableBody>
                        {season.teams.map((team) => (
                            <TableRow key={team.teamKey}>
                                <TableHead scope='row'>
                                    {team.name}
                                    {team.teamKey === userTeamKey && ' (you)'}
                                </TableHead>
                                {season.categories.map((category) => {
                                    const rank = ranks.get(category.id)?.get(team.teamKey);
                                    return (
                                        <TableCell key={category.id} className={statCell}>
                                            {statValue(category, team.values[category.id])}
                                            {rank !== undefined && (
                                                <span className='block text-xs text-muted-foreground'>Rank {rank}</span>
                                            )}
                                        </TableCell>
                                    );
                                })}
                            </TableRow>
                        ))}
                    </TableBody>
                </Table>
            </details>
        </section>
    );
}

const MATCHUP_LABELS = {
    ahead: 'Leading',
    behind: 'Trailing',
    tied: 'Tied',
    unavailable: 'Unavailable'
} as const;

/** Display the Yahoo scoreboard from the manager’s side of the current pairing. */
export function LeagueMatchup({ matchup, userTeamKey }: { matchup: YahooMatchup; userTeamKey: string }) {
    const yourTeam = matchup.teams.find((team) => team.teamKey === userTeamKey);
    const opponent = matchup.teams.find((team) => team.teamKey !== userTeamKey);

    if (matchup.coverage === 'unavailable' || !yourTeam || !opponent) {
        return <p role='status'>Yahoo’s current matchup results are unavailable for this league.</p>;
    }

    const startsOn = shortDate(matchup.startsOn);
    const endsOn = shortDate(matchup.endsOn);
    const week = matchup.week === null ? null : `Week ${matchup.week}`;
    const period = [week, [startsOn, endsOn].filter(Boolean).join(' – ')].filter(Boolean).join(' · ');
    const outcomes = new Map(matchup.results.map(({ categoryId, outcome }) => [categoryId, outcome]));

    return (
        <section aria-labelledby='matchup-title' className='min-w-0'>
            <h3 id='matchup-title' className='mt-0 mb-2 text-lg font-semibold'>
                Current matchup
            </h3>
            {period && <p className='mt-0 text-sm text-muted-foreground'>{period}</p>}
            {matchup.coverage === 'partial' && (
                <p className='mt-0 text-sm text-muted-foreground' role='status'>
                    Some Yahoo credited results are unavailable.
                </p>
            )}
            <Table
                containerLabel='Yahoo current matchup results'
                containerClassName='rounded-xl border border-border bg-card'
            >
                <TableHeader>
                    <TableRow>
                        <TableHead scope='col'>Category</TableHead>
                        <TableHead scope='col' className={statCell}>
                            {yourTeam.name} (you)
                        </TableHead>
                        <TableHead scope='col' className={statCell}>
                            {opponent.name}
                        </TableHead>
                        <TableHead scope='col'>Result</TableHead>
                    </TableRow>
                </TableHeader>
                <TableBody>
                    {matchup.categories.map((category) => (
                        <TableRow key={category.id}>
                            <TableHead scope='row'>{category.label}</TableHead>
                            <TableCell className={statCell}>
                                {statValue(category, yourTeam.values[category.id])}
                            </TableCell>
                            <TableCell className={statCell}>
                                {statValue(category, opponent.values[category.id])}
                            </TableCell>
                            <TableCell>{MATCHUP_LABELS[outcomes.get(category.id) ?? 'unavailable']}</TableCell>
                        </TableRow>
                    ))}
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

/** Advice is an estimate based on the saved build and the selected category view. */
export function SwapAdvice({
    categories,
    hasProfile,
    result,
    error,
    loading,
    onRequest
}: {
    categories: YahooCategory[];
    hasProfile: boolean;
    result: YahooRecommendations | undefined;
    error: ReactNode;
    loading: boolean;
    onRequest: () => void;
}) {
    const noMatches = result?.recommendations.length === 0 && result.coverage !== 'unavailable';

    return (
        <section aria-labelledby='advice-title' className='min-w-0 border-t border-border pt-5'>
            <h3 id='advice-title' className='mt-0 mb-2 text-lg font-semibold'>
                Add/drop advice
            </h3>
            {!hasProfile && (
                <div className='flex flex-wrap items-center gap-3'>
                    <p className='m-0 text-muted-foreground'>
                        Set your category priorities for personalized suggestions.
                    </p>
                    <LinkButton to='/onboard' search={{ start: 'not-sure' }} variant='outline'>
                        Take the quiz
                    </LinkButton>
                </div>
            )}
            {hasProfile && !error && !loading && (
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
            {result?.coverage === 'partial' && (
                <p className='mt-0 text-sm text-muted-foreground'>
                    Some Yahoo player stats or availability are missing.
                </p>
            )}
            {noMatches && (
                <p role='status'>No roster-compatible swaps improve a target category with the current Yahoo data.</p>
            )}
            {!!result?.recommendations.length && (
                <>
                    <p className='mt-0 text-sm text-muted-foreground'>
                        Estimated per-game changes for compatible roster slots. Yahoo applies acquisition limits and
                        waiver rules.
                    </p>
                    <ul className='m-0 divide-y divide-border rounded-xl border border-border bg-card px-4'>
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
