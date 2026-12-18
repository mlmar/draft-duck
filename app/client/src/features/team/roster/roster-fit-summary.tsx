import { signedGap } from '@/shared/formatting/format-stats';
import { summarizeRosterFit, type RosterFit } from '@/features/team/roster/roster-insights';
import {
    ordinal,
    type DraftProfile,
    type YahooCategory,
    type YahooRosterBuild,
    type YahooRosterOpportunity
} from '@draft-duck/core';
import { cn } from '@/shared/utils';
import { type ReactNode } from 'react';

/** Lead with two saved-build findings and the closest measured roster gap. */
export function RosterFitSummary({
    profile,
    categories,
    userTeamKey,
    actual,
    fit,
    opportunities,
    gapHref,
    loading,
    error,
    action
}: {
    profile: DraftProfile | null;
    categories: YahooCategory[];
    userTeamKey: string;
    actual?: YahooRosterBuild;
    fit: RosterFit;
    opportunities?: YahooRosterOpportunity[];
    gapHref: string;
    loading: boolean;
    error?: ReactNode;
    action: ReactNode;
}) {
    const saved = profile ? summarizeRosterFit(categories, profile, userTeamKey, actual) : null;
    const weakness = saved?.gap;
    const strongest = saved?.strongest;
    const hasRanks = !!(weakness || strongest);
    const smallestGap = opportunities?.find(
        ({ shortfall, relativeShortfall }) => shortfall !== null && shortfall > 0 && relativeShortfall !== null
    );

    let status = '';
    if (loading) status = 'Comparing your roster with your league…';
    else if (!actual || actual.coverage === 'unavailable') status = 'Roster comparisons are unavailable.';
    else if (saved && !saved.hasWeightedCategories)
        status = 'Your build gives no weight to the categories Yahoo returned.';
    else if (saved && fit.score === null) status = 'Some categories in your build are missing league ranks.';
    else if (actual.coverage === 'partial')
        status = 'Some teams are missing stats. We compare teams with available data.';

    return (
        <section aria-labelledby='roster-insights-title' className='panel-surface panel-inset grid min-w-0 gap-3 py-3'>
            <header className='flex flex-wrap items-center justify-between gap-x-3 gap-y-2'>
                <h2 id='roster-insights-title' className='panel-title'>
                    Roster at a glance
                </h2>
                {action}
            </header>
            {(hasRanks || smallestGap) && (
                <dl className='m-0 grid grid-cols-2 gap-x-2 gap-y-2 border-t border-border pt-3 sm:flex sm:gap-3'>
                    {weakness && (
                        <div
                            className={cn(
                                'min-w-0 rounded-md bg-[var(--heat-bad)] px-3 py-2 sm:flex-1',
                                !strongest && 'col-span-2'
                            )}
                            aria-describedby='roster-insights-basis'
                        >
                            <dt className='text-sm font-medium'>Priority weakness</dt>
                            <dd className='m-0 text-sm tabular-nums'>
                                <strong className='block text-lg wrap-anywhere'>{weakness.label}</strong>
                                {ordinal(weakness.rank)}
                            </dd>
                        </div>
                    )}
                    {strongest && (
                        <div
                            className={cn(
                                'min-w-0 rounded-md bg-[var(--heat-good)] px-3 py-2 sm:flex-1',
                                !weakness && 'col-span-2'
                            )}
                            aria-describedby='roster-insights-basis'
                        >
                            <dt className='text-sm font-medium'>Strongest category</dt>
                            <dd className='m-0 text-sm tabular-nums'>
                                <strong className='block text-lg wrap-anywhere'>{strongest.label}</strong>
                                {ordinal(strongest.rank)}
                            </dd>
                        </div>
                    )}
                    {smallestGap && (
                        <div className='relative col-span-2 min-w-0 rounded-md bg-muted px-3 py-2 sm:flex-1'>
                            <dt className='text-sm font-medium'>
                                <a
                                    href={gapHref}
                                    className='text-primary underline underline-offset-4 after:absolute after:inset-0'
                                >
                                    Smallest gap
                                </a>
                            </dt>
                            <dd className='m-0 text-sm tabular-nums'>
                                <strong className='block text-lg wrap-anywhere'>{smallestGap.category.label}</strong>
                                {signedGap(smallestGap.category, smallestGap.margin)}
                            </dd>
                        </div>
                    )}
                </dl>
            )}
            {hasRanks && (
                <p id='roster-insights-basis' className='m-0 text-sm text-muted-foreground'>
                    Category ranks for your build
                </p>
            )}
            {status && (!error || saved?.hasMeasurements) && (
                <p role='status' className='m-0 text-sm text-muted-foreground'>
                    {status}
                </p>
            )}
            {error}
        </section>
    );
}
