import { orderedCats } from '@/shared/categories/category-order';
import {
    CAT_LABELS,
    NAMED_BUILDS,
    TUNER_NEUTRAL,
    formatTuner,
    namedBuildHelper,
    stancesForArchetype,
    tunersForArchetype,
    type CatKey,
    type NamedBuildId
} from '@draft-duck/core';
import { WeightChart } from '@/build/editor/weight-chart';
import type { ReactNode } from 'react';

export const namedBuildCardClassName =
    'h-auto min-w-0 w-full flex-col items-start gap-0.5 whitespace-normal px-3 py-2 text-left';

// Show the build title, shared helper, and compact preset chart with stable accessibility description IDs.

export function BuildCardFace({
    id,
    enabledCats,
    chartCats = enabledCats,
    titleId,
    helperId,
    weightSummaryId,
    titleDetail
}: {
    id: NamedBuildId;
    enabledCats: readonly CatKey[];
    chartCats?: readonly CatKey[];
    titleId: string;
    helperId: string;
    weightSummaryId: string;
    titleDetail?: ReactNode;
}) {
    // Reuse onboarding's resolvers so each card preview reflects the same preset tuners and punt state.
    const tuners = tunersForArchetype(id, enabledCats);
    const stances = stancesForArchetype(id, enabledCats);
    const weightSummary = orderedCats(chartCats)
        .map((cat) => `${CAT_LABELS[cat]} ${formatTuner(tuners[cat] ?? TUNER_NEUTRAL)}`)
        .join(', ');

    return (
        <>
            <span className='flex w-full flex-wrap items-baseline justify-between gap-x-2'>
                <span id={titleId} className='font-medium'>
                    {NAMED_BUILDS[id].label}
                </span>
                {titleDetail}
            </span>
            <span id={helperId} className='block w-full text-sm font-normal whitespace-normal text-muted-foreground'>
                {namedBuildHelper(id, enabledCats)}
            </span>
            {/* The control description carries exact weights so the plot can stay hidden from screen readers. */}
            <span id={weightSummaryId} className='grid w-full gap-1'>
                <span className='sr-only'>
                    {weightSummary ? `Category weights: ${weightSummary}` : 'Weight chart unavailable'}
                </span>
                {chartCats.length > 0 && (
                    <span aria-hidden='true'>
                        <WeightChart enabledCats={chartCats} tuners={tuners} stances={stances} variant='mini' compact />
                    </span>
                )}
            </span>
        </>
    );
}
