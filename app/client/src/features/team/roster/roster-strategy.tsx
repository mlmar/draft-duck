import { useMediaQuery } from '@/shared/hooks/use-media-query';
import { Button } from '@/shared/ui/button';
import { orderedLeagueCategories } from '@/shared/categories/category-order';
import { StatPlaceholder } from '@/features/team/workspace/league-loading';
import { rosterStrategyRows, strengthLabel } from '@/features/team/roster/roster-insights';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/shared/ui/table';
import { cn } from '@/shared/utils';
import {
    archetypeLabel,
    formatTuner,
    ordinal,
    type DraftProfile,
    type YahooCategory,
    type YahooRosterBuild,
    type YahooRosterOpportunity
} from '@draft-duck/core';
import { Fragment, useState, type Ref } from 'react';
import { ChevronRight } from 'lucide-react';
import { signedGap } from '@/shared/formatting/format-stats';
import { ComparisonHelp, OpportunitySummary, rateLabel } from './roster-opportunities';

type StrategyEvidence = {
    categories: YahooCategory[];
    actual?: YahooRosterBuild;
    opportunities?: YahooRosterOpportunity[];
};

export function RosterStrength({
    build,
    categoryId,
    userTeamKey,
    loading
}: {
    build?: YahooRosterBuild;
    categoryId: string;
    userTeamKey?: string;
    loading?: boolean;
}) {
    if (loading) return <StatPlaceholder />;

    const percentile = build?.strengths[categoryId] ?? null;
    if (percentile === null) return <span className='text-muted-foreground'>Unavailable</span>;

    const rank = build?.ranks.find((row) => row.categoryId === categoryId && row.teamKey === userTeamKey)?.rank;

    return (
        <>
            {strengthLabel(percentile)}
            {rank !== undefined && <span className='text-muted-foreground tabular-nums'> ({ordinal(rank)})</span>}
        </>
    );
}

function StrategyPriority({ row }: { row: ReturnType<typeof rosterStrategyRows>[number] }) {
    const { action, actionId, priority } = row;
    const showWeight = priority.stance === 'custom' || (priority.weight > 0 && priority.weight !== 1);

    return (
        <>
            {action && actionId !== 'unavailable' && (
                <span
                    className={cn(
                        'inline-block rounded-sm px-1.5 py-0.5 font-semibold whitespace-normal',
                        actionId === 'improve' && 'bg-[var(--heat-bad)]',
                        actionId === 'maintain' && 'bg-[var(--heat-good)]',
                        actionId !== 'improve' && actionId !== 'maintain' && 'bg-muted'
                    )}
                >
                    {action}
                </span>
            )}
            <span className='block text-muted-foreground'>
                {priority.label}
                {showWeight && ` (${formatTuner(priority.weight)}×)`}
            </span>
        </>
    );
}

type StrategyProps = StrategyEvidence & { saved: DraftProfile | null };

export function RosterStrategy({
    headingRef,
    season,
    ...props
}: StrategyProps & {
    headingRef: Ref<HTMLHeadingElement>;
    season: string | null;
    userTeamKey: string;
    loading: boolean;
}) {
    return (
        <section aria-labelledby='roster-strategy-title' className='panel-surface panel-inset grid min-w-0 gap-2 py-3'>
            <h3
                ref={headingRef}
                tabIndex={-1}
                id='roster-strategy-title'
                className='panel-title scroll-mt-[calc(var(--league-toolbar-bottom)_+_1rem)]'
            >
                Current roster rankings
            </h3>
            <p className='m-0 text-sm text-muted-foreground'>
                Based on your current players’ season averages per game. Rankings change as you add, drop or trade
                players.
            </p>
            <OpportunitySummary rows={props.opportunities} loading={props.loading} />
            {props.actual?.coverage === 'partial' && (
                <p className='m-0 text-sm text-muted-foreground'>Ranks use teams with available Yahoo stats.</p>
            )}
            <RosterStrategyComparison {...props} />
            <ComparisonHelp season={season} strategy />
        </section>
    );
}

function RateDetails({ row }: { row: YahooRosterOpportunity }) {
    return (
        <div className='grid gap-1 text-sm'>
            <div className='flex flex-wrap gap-x-5 tabular-nums'>
                <span>
                    Your per-game rate <strong>{rateLabel(row.category, row.ownRate)}</strong>
                </span>
                <span>
                    League median <strong>{rateLabel(row.category, row.peerMedian)}</strong>
                </span>
            </div>
            {row.shortfall !== null && row.shortfall > 0 && row.relativeShortfall === null && <span>Unranked gap</span>}
            {row.peerCount < row.totalPeers && (
                <span>
                    {row.peerCount} of {row.totalPeers} other teams had usable stats
                </span>
            )}
        </div>
    );
}

export function RosterStrategyComparison({
    saved,
    preset,
    presetName,
    categories,
    actual,
    opportunities,
    userTeamKey,
    loading
}: StrategyProps & { preset?: DraftProfile; presetName?: string; userTeamKey?: string; loading?: boolean }) {
    const [expanded, setExpanded] = useState<string[]>([]);
    const isDesktop = useMediaQuery('(min-width: 768px)');
    const showRosterColumn = !preset;

    function toggleCategory(id: string) {
        setExpanded((ids) => (ids.includes(id) ? ids.filter((current) => current !== id) : [...ids, id]));
    }

    const gaps = new Map(opportunities?.map((row) => [row.category.id, row]));
    const builds = [
        { title: 'Your Build', name: saved && (archetypeLabel(saved.archetypeId) ?? 'Custom build'), profile: saved },
        { title: 'Preview', name: presetName, profile: preset }
    ].flatMap(({ title, name, profile }) => {
        if (!profile) return [];

        const rows = rosterStrategyRows(categories, profile, actual, opportunities);
        return [
            {
                title,
                name,
                firstImprovement: rows.find(({ actionId }) => actionId === 'improve')?.category.label,
                byCategory: new Map(rows.map((row) => [row.category.id, row]))
            }
        ];
    });

    if (!categories.length) return null;

    // On mobile the rank shares the category cell, so details span one fewer column.
    const detailColumns = builds.length + (isDesktop ? 3 : 2);

    return (
        <Table aria-label='Current roster rankings by build' aria-busy={loading} className='table-fixed text-sm'>
            <TableHeader className='bg-muted'>
                <TableRow>
                    <TableHead
                        scope='col'
                        className={cn(
                            'w-[27%] px-1.5 whitespace-normal sm:px-2',
                            showRosterColumn && 'w-[34%] md:w-auto'
                        )}
                    >
                        Category
                    </TableHead>
                    {showRosterColumn && (
                        <TableHead scope='col' className='hidden w-[23%] px-2 whitespace-normal md:table-cell'>
                            Your roster
                        </TableHead>
                    )}
                    {showRosterColumn && (
                        <TableHead scope='col' className='w-[25%] px-1 text-right md:w-auto md:text-center'>
                            Gap
                        </TableHead>
                    )}
                    {builds.map(({ title, name, firstImprovement }) => (
                        <TableHead
                            key={title}
                            scope='col'
                            className='px-1.5 py-2 align-top whitespace-normal wrap-anywhere sm:px-2'
                        >
                            <span className='block text-muted-foreground'>{title}</span>
                            {name && <strong className='block'>{name}</strong>}
                            {!name && loading && <StatPlaceholder />}
                            {!name && !loading && <span className='block'>Unavailable</span>}
                            {firstImprovement && (
                                <span className='mt-0.5 block text-muted-foreground'>
                                    Improve {firstImprovement} first
                                </span>
                            )}
                        </TableHead>
                    ))}
                </TableRow>
            </TableHeader>
            <TableBody>
                {orderedLeagueCategories(categories).map((category) => {
                    const gap = gaps.get(category.id);
                    const expandable = showRosterColumn && !!gap && !loading;
                    const open = expanded.includes(category.id);
                    const strength = (
                        <RosterStrength
                            build={actual}
                            categoryId={category.id}
                            userTeamKey={userTeamKey}
                            loading={loading}
                        />
                    );

                    return (
                        <Fragment key={category.id}>
                            <TableRow
                                className={expandable ? 'cursor-pointer' : undefined}
                                onClick={expandable ? () => toggleCategory(category.id) : undefined}
                            >
                                <TableHead
                                    scope='row'
                                    className='px-1.5 py-2 align-top whitespace-normal wrap-anywhere sm:px-2'
                                >
                                    {expandable ? (
                                        <Button
                                            variant='ghost'
                                            type='button'
                                            className='h-auto min-h-11 w-full justify-start gap-1 px-0 text-left whitespace-normal'
                                            aria-expanded={open}
                                        >
                                            <ChevronRight
                                                aria-hidden='true'
                                                className={cn('size-4 shrink-0', open && 'rotate-90')}
                                            />
                                            {category.label}
                                        </Button>
                                    ) : (
                                        <strong className='block'>{category.label}</strong>
                                    )}
                                    <span className={cn('block font-normal', showRosterColumn && 'md:hidden')}>
                                        {showRosterColumn && <span className='sr-only'>Your roster </span>}
                                        {strength}
                                    </span>
                                </TableHead>
                                {showRosterColumn && (
                                    <TableCell className='hidden px-2 align-middle whitespace-normal wrap-anywhere md:table-cell'>
                                        {strength}
                                    </TableCell>
                                )}
                                {showRosterColumn && (
                                    <TableCell className='px-1 text-right font-medium tabular-nums whitespace-normal wrap-anywhere md:text-center'>
                                        {loading ? <StatPlaceholder /> : signedGap(category, gap?.margin ?? null)}
                                    </TableCell>
                                )}
                                {builds.map(({ title, byCategory }) => {
                                    const row = byCategory.get(category.id);
                                    return (
                                        <TableCell
                                            key={title}
                                            className='px-1.5 align-middle whitespace-normal wrap-anywhere sm:px-2'
                                        >
                                            {row && <StrategyPriority row={row} />}
                                            {!row && loading && <StatPlaceholder />}
                                            {!row && !loading && '—'}
                                        </TableCell>
                                    );
                                })}
                            </TableRow>
                            {open && gap && !loading && (
                                <TableRow>
                                    <TableCell colSpan={detailColumns} className='bg-muted whitespace-normal'>
                                        <RateDetails row={gap} />
                                    </TableCell>
                                </TableRow>
                            )}
                        </Fragment>
                    );
                })}
            </TableBody>
        </Table>
    );
}
