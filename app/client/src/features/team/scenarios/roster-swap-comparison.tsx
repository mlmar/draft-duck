import { orderedLeagueCategories } from '@/shared/categories/category-order';
import type { BuildImpact, CategoryImpact } from '@/features/team/scenarios/build-impact';
import { LeagueStatus } from '@/features/team/workspace/league-loading';
import { categoryBuildPriority, fitLabel, type RosterFit } from '@/features/team/roster/roster-insights';
import { RosterStrength } from '@/features/team/roster/roster-strategy';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/shared/ui/table';
import { statDelta } from '@/shared/formatting/format-stats';
import { cn } from '@/shared/utils';
import { formatTuner, type DraftProfile, type YahooCategory, type YahooRosterBuild } from '@draft-duck/core';

type RosterSwapComparisonProps = {
    categories: YahooCategory[];
    profile: DraftProfile;
    hasSavedBuild: boolean;
    userTeamKey: string;
    actual?: YahooRosterBuild;
    scenario?: YahooRosterBuild;
    hasReplacements: boolean;
    actualFit: RosterFit;
    scenarioFit?: RosterFit;
    fitComparable: boolean;
    impact?: BuildImpact;
    loading: boolean;
};

function SwapChange({ change, comparable }: { change?: CategoryImpact; comparable: boolean }) {
    if (!comparable) return <span className='text-muted-foreground'>Unavailable</span>;
    if (!change) return <span className='text-muted-foreground'>No change</span>;

    const improved = change.direction === 'improved';
    return (
        <span
            className={cn(
                'font-medium tabular-nums',
                improved
                    ? 'text-[color-mix(in_srgb,var(--strength-good)_80%,var(--foreground))]'
                    : 'text-[color-mix(in_srgb,var(--strength-bad)_80%,var(--foreground))]'
            )}
        >
            {improved ? 'Improved' : 'Declined'} ({change.delta})
        </span>
    );
}

export function RosterSwapComparison({
    categories,
    profile,
    hasSavedBuild,
    userTeamKey,
    actual,
    scenario,
    hasReplacements,
    actualFit,
    scenarioFit,
    fitComparable,
    impact,
    loading
}: RosterSwapComparisonProps) {
    const rows = orderedLeagueCategories(categories).filter(({ key }) => key !== null);
    if (rows.length === 0) {
        return (
            <p className='mt-1 mb-0 text-sm text-muted-foreground'>
                Yahoo didn’t return categories we can compare with your build.
            </p>
        );
    }

    const before = actual?.teams.find(({ teamKey }) => teamKey === userTeamKey)?.values;
    const after = scenario?.teams.find(({ teamKey }) => teamKey === userTeamKey)?.values;
    const fitChange =
        fitComparable && actualFit.score !== null && scenarioFit?.score != null
            ? Math.round(scenarioFit.score) - Math.round(actualFit.score)
            : null;

    let notice = '';
    if (loading) notice = 'Loading roster strengths…';
    else if (hasReplacements && scenario?.coverage !== 'complete') {
        notice = 'Some stats are unavailable for this swap.';
    } else if (!actual || actual.coverage === 'unavailable') {
        notice = 'Yahoo roster strengths are unavailable.';
    } else if (actual.coverage === 'partial') {
        notice = 'Ranks use the teams with available Yahoo stats.';
    }

    return (
        <>
            <div className='my-2 grid gap-1 border-y border-border py-2 text-sm' aria-live='polite'>
                <strong>{hasSavedBuild ? 'Saved build fit' : 'Neutral preview'}</strong>
                <span>
                    Current roster <strong>{fitLabel(actualFit)}</strong>
                </span>
                {hasReplacements && (
                    <span>
                        After swap <strong>{scenarioFit ? fitLabel(scenarioFit) : 'Fit unavailable'}</strong>
                    </span>
                )}
                {!hasReplacements && <span>Choose a player to replace.</span>}
                {fitChange !== null && (
                    <span>
                        {fitChange === 0 ? 'No overall fit change' : `${statDelta(fitChange)} overall fit points`}
                    </span>
                )}
                {hasReplacements && !fitComparable && (
                    <span className='text-muted-foreground'>
                        Fit change unavailable without matching category and team coverage.
                    </span>
                )}
            </div>
            <p className='mt-1 mb-2 text-sm text-muted-foreground'>
                Ranks compare current roster rates. Counting stat changes are per player per game. Shooting changes are
                in percentage points.
            </p>
            {notice && (
                <LeagueStatus>
                    <p role='status' className='m-0 text-sm'>
                        {notice}
                    </p>
                </LeagueStatus>
            )}
            <Table
                aria-label='Swap comparison by category'
                aria-busy={loading}
                containerClassName='panel-surface'
                className='table-fixed text-sm'
            >
                <TableHeader className='bg-muted'>
                    <TableRow>
                        <TableHead scope='col' className='px-2 whitespace-normal'>
                            Category
                        </TableHead>
                        <TableHead scope='col' className='px-2 whitespace-normal'>
                            Current roster
                        </TableHead>
                        {hasReplacements && (
                            <>
                                <TableHead scope='col' className='px-2 whitespace-normal'>
                                    After swap<span className='md:hidden'> / change</span>
                                </TableHead>
                                <TableHead scope='col' className='hidden px-2 whitespace-normal md:table-cell'>
                                    Change
                                </TableHead>
                            </>
                        )}
                    </TableRow>
                </TableHeader>
                <TableBody>
                    {rows.map((category) => {
                        const { id, label } = category;
                        const priority = categoryBuildPriority(category, profile);
                        const comparableRates = Number.isFinite(before?.[id]) && Number.isFinite(after?.[id]);
                        const change = <SwapChange comparable={comparableRates} change={impact?.changes.get(id)} />;

                        return (
                            <TableRow key={id}>
                                <TableHead
                                    scope='row'
                                    className='px-2 py-1.5 align-top whitespace-normal wrap-anywhere'
                                >
                                    <strong className='block'>{label}</strong>
                                    <span className='font-normal text-muted-foreground'>
                                        {priority.label}
                                        {priority.stance === 'custom' && ` (${formatTuner(priority.weight)}×)`}
                                    </span>
                                </TableHead>
                                <TableCell className='px-2 py-1.5 align-top whitespace-normal wrap-anywhere'>
                                    <RosterStrength
                                        build={actual}
                                        categoryId={id}
                                        userTeamKey={userTeamKey}
                                        loading={loading}
                                    />
                                </TableCell>
                                {hasReplacements && (
                                    <>
                                        <TableCell className='px-2 py-1.5 align-top whitespace-normal wrap-anywhere'>
                                            <RosterStrength
                                                build={scenario}
                                                categoryId={id}
                                                userTeamKey={userTeamKey}
                                            />
                                            <span className='block md:hidden'>{change}</span>
                                        </TableCell>
                                        <TableCell className='hidden px-2 py-1.5 align-top whitespace-normal wrap-anywhere md:table-cell'>
                                            {change}
                                        </TableCell>
                                    </>
                                )}
                            </TableRow>
                        );
                    })}
                </TableBody>
            </Table>
        </>
    );
}
