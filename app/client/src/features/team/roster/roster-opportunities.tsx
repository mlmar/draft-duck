import { StatPlaceholder } from '../workspace/league-loading';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/shared/ui/table';
import { isPercent, signedGap } from '@/shared/formatting/format-stats';
import type { YahooRosterOpportunity } from '@draft-duck/core';
import type { Ref } from 'react';

const gapFormat = new Intl.NumberFormat(undefined, { maximumFractionDigits: 2 });
const percentRateFormat = new Intl.NumberFormat(undefined, { style: 'percent', maximumFractionDigits: 2 });

export function rateLabel(category: YahooRosterOpportunity['category'], rate: number | null) {
    if (rate === null) return 'Unavailable';
    return isPercent(category) ? percentRateFormat.format(rate) : gapFormat.format(rate);
}

function OpportunityRows({
    rows,
    label,
    loading = false
}: {
    rows: YahooRosterOpportunity[];
    label: string;
    loading?: boolean;
}) {
    return (
        <Table aria-label={label} aria-busy={loading} className='min-w-[18rem] table-fixed text-sm tabular-nums'>
            <colgroup>
                <col className='w-1/5' />
                <col className='w-[28%]' />
                <col />
                <col />
            </colgroup>
            <TableHeader className='bg-muted'>
                <TableRow>
                    <TableHead scope='col' className='px-1.5 sm:px-2'>
                        Stat
                    </TableHead>
                    <TableHead scope='col' className='px-1.5 text-right whitespace-normal sm:px-2'>
                        Gap
                    </TableHead>
                    <TableHead scope='col' className='px-1.5 text-right whitespace-normal sm:px-2'>
                        Your rate
                    </TableHead>
                    <TableHead scope='col' className='px-1.5 text-right whitespace-normal sm:px-2'>
                        Median
                    </TableHead>
                </TableRow>
            </TableHeader>
            <TableBody>
                {loading && (
                    <TableRow aria-hidden='true'>
                        <TableHead>
                            <StatPlaceholder />
                        </TableHead>
                        <TableCell className='text-right'>
                            <StatPlaceholder />
                        </TableCell>
                        <TableCell className='text-right'>
                            <StatPlaceholder />
                        </TableCell>
                        <TableCell className='text-right'>
                            <StatPlaceholder />
                        </TableCell>
                    </TableRow>
                )}
                {rows.map((row) => (
                    <TableRow key={row.category.id}>
                        <TableHead scope='row' className='px-1.5 font-semibold whitespace-normal wrap-anywhere sm:px-2'>
                            {row.category.label}
                        </TableHead>
                        <TableCell className='px-1.5 text-right font-medium whitespace-normal sm:px-2'>
                            {signedGap(row.category, row.margin)}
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

    return (
        <section aria-labelledby='roster-opportunities-title' className='panel-surface panel-inset min-w-0 py-3'>
            <h3
                ref={headingRef}
                tabIndex={-1}
                id='roster-opportunities-title'
                className='panel-title scroll-mt-[calc(var(--league-toolbar-bottom)_+_0.5rem)]'
            >
                Roster opportunities
            </h3>
            <OpportunitySummary rows={rows} loading={loading} />
            {(gaps.length > 0 || loading) && (
                <OpportunityRows rows={gaps} label='Gaps to the league median' loading={loading && !gaps.length} />
            )}
            {competitive.length > 0 && (
                <details className='border-t border-border'>
                    <summary className='min-h-11 cursor-pointer py-3 text-sm font-medium'>
                        At or above league median
                    </summary>
                    <OpportunityRows rows={competitive} label='Categories at or above league median' />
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
            <ComparisonHelp season={season} />
        </section>
    );
}

export function OpportunitySummary({ rows = [], loading }: { rows?: YahooRosterOpportunity[]; loading: boolean }) {
    const below = rows.filter(({ shortfall }) => shortfall !== null && shortfall > 0).length;
    const competitive = rows.filter(({ shortfall }) => shortfall === 0).length;

    if (loading) return <p role='status'>Comparing Yahoo roster rates…</p>;
    if (!below && !competitive) return <p role='status'>League medians are unavailable.</p>;

    return (
        <div className='mt-3 grid gap-2 border-t border-border pt-3'>
            <dl className='m-0 grid grid-cols-2 gap-2 sm:gap-3'>
                <div className='flex flex-col justify-between rounded-md bg-muted px-3 py-2'>
                    <dt className='text-sm font-medium'>Below median</dt>
                    <dd className='m-0 text-lg font-semibold tabular-nums'>{below}</dd>
                </div>
                <div className='flex flex-col justify-between rounded-md bg-muted px-3 py-2'>
                    <dt className='text-sm font-medium'>At or above median</dt>
                    <dd className='m-0 text-lg font-semibold tabular-nums'>{competitive}</dd>
                </div>
            </dl>
            <p className='mt-0 mb-2 text-sm text-muted-foreground'>
                Gaps compare your roster with the league median. Positive values favor you, including fewer turnovers.
                Shooting gaps show percentage points.
            </p>
        </div>
    );
}

export function ComparisonHelp({ season, strategy = false }: { season: string | null; strategy?: boolean }) {
    return (
        <details className='border-t border-border text-sm'>
            <summary className='min-h-11 cursor-pointer py-3 font-medium'>How we compare teams</summary>
            <p className='mt-0 mb-2 text-muted-foreground'>
                We compare your current roster’s {season ? `${season} ` : ''}season rates with the median of the other
                teams in your league. Counting stats average each player’s per-game numbers.{' '}
                {!strategy && 'Smaller gaps come first, relative to how much teams differ in each stat.'} Each category
                needs usable stats for your roster and at least three other teams with complete samples. If the other
                teams all have the same rate, we can show the gap without ranking it. Shooting percentages use total
                makes and attempts.
            </p>
            {strategy && (
                <p>
                    Strong and Weak mark the top and bottom thirds of the league. Expand a category to compare your rate
                    with the median.
                </p>
            )}
        </details>
    );
}
