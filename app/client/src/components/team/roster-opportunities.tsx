import { isPercent } from '@/lib/format-stats';
import type { YahooRosterOpportunity } from '@draft-duck/core';
import type { Ref } from 'react';

const gapFormat = new Intl.NumberFormat(undefined, { maximumFractionDigits: 2 });
const percentRateFormat = new Intl.NumberFormat(undefined, { style: 'percent', maximumFractionDigits: 2 });

function rateLabel(category: YahooRosterOpportunity['category'], rate: number | null) {
    if (rate === null) return 'unavailable';
    return isPercent(category) ? percentRateFormat.format(rate) : gapFormat.format(rate);
}

function gapLabel({ category, shortfall, relativeShortfall }: YahooRosterOpportunity) {
    if (shortfall === null) return 'Benchmark unavailable';
    if (shortfall === 0) return 'Meets peer benchmark';

    const percent = isPercent(category);
    const amount = shortfall * (percent ? 100 : 1);
    const value = amount < 0.01 ? '<0.01' : gapFormat.format(amount);
    const direction = category.direction === 'lower' ? 'fewer' : 'more';
    const gap = percent ? `${value} pp ${direction}` : `${value} ${direction} per sampled player-game`;

    return relativeShortfall === null ? `${gap} · Flat peer spread` : gap;
}

function OpportunityRows({ rows }: { rows: YahooRosterOpportunity[] }) {
    return (
        <dl className='m-0 divide-y divide-border text-sm'>
            {rows.map((row) => (
                <div key={row.category.id} className='grid grid-cols-[minmax(3rem,auto)_1fr] gap-x-3 py-2'>
                    <dt className='font-semibold'>{row.category.label}</dt>
                    <dd className='m-0 min-w-0'>
                        <span className='block font-medium tabular-nums'>{gapLabel(row)}</span>
                        <span className='block text-muted-foreground tabular-nums'>
                            Your rate {rateLabel(row.category, row.ownRate)}
                            {' · '}Peer median {rateLabel(row.category, row.peerMedian)}
                            {' · '}
                            {row.peerCount} of {row.totalPeers} peer rosters
                        </span>
                    </dd>
                </div>
            ))}
        </dl>
    );
}

export function RosterOpportunities({
    rows,
    season,
    loading,
    headingRef
}: {
    rows?: YahooRosterOpportunity[];
    season: string | null;
    loading: boolean;
    headingRef: Ref<HTMLHeadingElement>;
}) {
    const gaps = rows?.filter(({ shortfall }) => shortfall !== null && shortfall > 0) ?? [];
    const competitive = rows?.filter(({ shortfall }) => shortfall === 0) ?? [];
    const unavailable = rows?.filter(({ shortfall }) => shortfall === null) ?? [];

    let notice: string | undefined;
    if (loading) notice = 'Comparing Yahoo roster rates…';
    else if (!gaps.length && !competitive.length) notice = 'Roster benchmarks are unavailable.';
    else if (!gaps.length) notice = 'Your roster meets the peer median in every comparable category.';

    return (
        <section aria-labelledby='roster-opportunities-title' className='panel-surface panel-inset min-w-0 py-3'>
            <h3 ref={headingRef} tabIndex={-1} id='roster-opportunities-title' className='panel-title'>
                Current roster opportunities
            </h3>
            <p className='mt-1 mb-2 text-sm text-muted-foreground'>
                {season ? `Yahoo ${season} season rates for the selected roster` : 'Yahoo roster season rates'}
                {' · '}Compared with the median of other rosters.
            </p>
            {notice && (
                <p role='status' className='my-2 text-sm'>
                    {notice}
                </p>
            )}
            {gaps.length > 0 && <OpportunityRows rows={gaps} />}
            {competitive.length > 0 && (
                <details className='border-t border-border'>
                    <summary className='cursor-pointer py-3 text-sm font-medium'>
                        Categories meeting the benchmark
                    </summary>
                    <OpportunityRows rows={competitive} />
                </details>
            )}
            {unavailable.length > 0 && (
                <details className='border-t border-border'>
                    <summary className='cursor-pointer py-3 text-sm font-medium'>Unavailable comparisons</summary>
                    <OpportunityRows rows={unavailable} />
                </details>
            )}
            <details className='border-t border-border text-sm'>
                <summary className='cursor-pointer py-3 font-medium'>How roster gaps are compared</summary>
                <p className='mt-0 mb-2 text-muted-foreground'>
                    Each category needs a measured rate for your roster and at least three other rosters with complete
                    samples. Positive gaps are ordered by their size relative to the spread of those peer rates. A flat
                    spread allows a raw gap only. Shooting rates combine makes and attempts.
                </p>
            </details>
        </section>
    );
}
