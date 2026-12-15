import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { isPercent } from '@/lib/format-stats';
import type { YahooRosterOpportunity } from '@draft-duck/core';
import type { Ref } from 'react';

const gapFormat = new Intl.NumberFormat(undefined, { maximumFractionDigits: 2 });
const percentRateFormat = new Intl.NumberFormat(undefined, { style: 'percent', maximumFractionDigits: 2 });

function rateLabel(category: YahooRosterOpportunity['category'], rate: number | null) {
    if (rate === null) return 'Unavailable';
    return isPercent(category) ? percentRateFormat.format(rate) : gapFormat.format(rate);
}

export function rosterOpportunityGap({ category, shortfall }: YahooRosterOpportunity) {
    if (shortfall === null) return 'Benchmark unavailable';
    if (shortfall === 0) return 'Meets benchmark';

    const percent = isPercent(category);
    const amount = shortfall * (percent ? 100 : 1);
    const value = amount < 0.01 ? '<0.01' : gapFormat.format(amount);
    const direction = category.direction === 'lower' ? 'fewer' : 'more';
    if (percent) return `${value} percentage ${value === gapFormat.format(1) ? 'point' : 'points'}`;
    return `${value} ${direction}`;
}

function OpportunityRows({ rows, label }: { rows: YahooRosterOpportunity[]; label: string }) {
    return (
        <Table aria-label={label} className='text-sm tabular-nums'>
            <TableHeader className='bg-muted'>
                <TableRow>
                    <TableHead scope='col' className='px-1.5 sm:px-2'>
                        Stat
                    </TableHead>
                    <TableHead scope='col' className='w-2/5 px-1.5 whitespace-normal sm:px-2'>
                        Gap
                    </TableHead>
                    <TableHead scope='col' className='px-1.5 text-right whitespace-normal sm:px-2'>
                        Your rate
                    </TableHead>
                    <TableHead scope='col' className='px-1.5 text-right whitespace-normal sm:px-2'>
                        Typical rate
                    </TableHead>
                </TableRow>
            </TableHeader>
            <TableBody>
                {rows.map((row) => (
                    <TableRow key={row.category.id}>
                        <TableHead scope='row' className='px-1.5 font-semibold whitespace-normal wrap-anywhere sm:px-2'>
                            {row.category.label}
                        </TableHead>
                        <TableCell className='px-1.5 font-medium whitespace-normal sm:px-2'>
                            {rosterOpportunityGap(row)}
                            {row.shortfall !== null && row.shortfall > 0 && row.relativeShortfall === null && (
                                <span className='block font-normal text-muted-foreground'>Unranked gap</span>
                            )}
                            {row.peerCount < row.totalPeers && (
                                <span className='block font-normal text-muted-foreground'>
                                    {row.peerCount} of {row.totalPeers} other teams had usable stats
                                </span>
                            )}
                        </TableCell>
                        <TableCell className='px-1.5 text-right whitespace-normal wrap-anywhere sm:px-2'>
                            {rateLabel(row.category, row.ownRate)}
                        </TableCell>
                        <TableCell className='px-1.5 text-right whitespace-normal wrap-anywhere sm:px-2'>
                            {rateLabel(row.category, row.peerMedian)}
                        </TableCell>
                    </TableRow>
                ))}
            </TableBody>
        </Table>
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
    else if (!gaps.length) notice = 'Your roster meets the benchmark in every comparable category.';

    return (
        <section aria-labelledby='roster-opportunities-title' className='panel-surface panel-inset min-w-0 py-3'>
            <h3 ref={headingRef} tabIndex={-1} id='roster-opportunities-title' className='panel-title'>
                Roster opportunities
            </h3>
            <p className='mt-1 mb-2 text-sm text-muted-foreground'>
                We compare your current roster’s {season ? `${season} ` : ''}season stats with what’s typical for the
                other teams in your league. Counting stats average each player’s per-game numbers. Smaller gaps come
                first, relative to how much teams differ in each stat.
            </p>
            {notice && (
                <p role='status' className='my-2 text-sm'>
                    {notice}
                </p>
            )}
            {gaps.length > 0 && <OpportunityRows rows={gaps} label='Gaps to the typical rate' />}
            {competitive.length > 0 && (
                <details className='border-t border-border'>
                    <summary className='min-h-11 cursor-pointer py-3 text-sm font-medium'>
                        Meeting the benchmark
                    </summary>
                    <OpportunityRows rows={competitive} label='Categories meeting the benchmark' />
                </details>
            )}
            {unavailable.length > 0 && (
                <details className='border-t border-border'>
                    <summary className='min-h-11 cursor-pointer py-3 text-sm font-medium'>
                        Unavailable comparisons
                    </summary>
                    <OpportunityRows rows={unavailable} label='Unavailable comparisons' />
                </details>
            )}
            <details className='border-t border-border text-sm'>
                <summary className='min-h-11 cursor-pointer py-3 font-medium'>How we compare teams</summary>
                <p className='mt-0 mb-2 text-muted-foreground'>
                    To find the typical rate, we sort the other teams’ rates and use the value in the middle. With an
                    even number of teams, we average the two values in the middle.
                </p>
                <p className='mt-0 mb-2 text-muted-foreground'>
                    Each category needs usable stats for your roster and at least three other teams with complete
                    samples. If the other teams all have the same rate, we can show the gap without ranking it. Shooting
                    percentages use total makes and attempts.
                </p>
            </details>
        </section>
    );
}
