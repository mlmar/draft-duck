import { LinkButton } from '@/components/link-button';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { formatTuner, profileWeight, TUNER_MAX, TUNER_NEUTRAL, TUNER_PUNT } from '@draft-duck/core';
import type { DraftProfile, YahooCategory, YahooRosterBuild } from '@draft-duck/core';
import type { ReactNode } from 'react';

type RosterBuildChartProps = {
    categories: YahooCategory[];
    profile: DraftProfile | null;
    profileLoading: boolean;
    build?: YahooRosterBuild;
    loading: boolean;
    error: ReactNode;
};

/** Align a neutral saved weight with the 50th percentile on the shared track. */
function priorityWidth(weight: number) {
    if (weight <= TUNER_NEUTRAL) return (weight / TUNER_NEUTRAL) * 50;
    return 50 + ((weight - TUNER_NEUTRAL) / (TUNER_MAX - TUNER_NEUTRAL)) * 50;
}

export function RosterBuildChart({
    categories,
    profile,
    profileLoading,
    build,
    loading,
    error
}: RosterBuildChartProps) {
    const rows = categories.flatMap(({ id, key, label }) => {
        if (!key) return [];

        let weight: number | null = null;
        if (profile?.enabledCats.includes(key)) {
            weight = profile.stances[key] === 'punt' ? TUNER_PUNT : profileWeight(profile, key);
        }
        return [{ id, label, weight, strength: build?.strengths[id] ?? null }];
    });

    if (!rows.length) return null;

    return (
        <section className='mb-5 border-b border-border pb-4' aria-labelledby='roster-build-title'>
            <h4 id='roster-build-title' className='m-0 text-base font-semibold'>
                Roster build
            </h4>
            <p className='mt-1 mb-3 text-sm text-muted-foreground'>
                Current roster percentiles compare your players’ Yahoo season production with other league rosters. A
                weight of 1 aligns with the 50th percentile on the chart.
            </p>
            {!profile && !profileLoading && (
                <div className='mb-3 flex flex-wrap items-center gap-2'>
                    <p className='m-0 text-sm text-muted-foreground'>Save a build to compare your priorities.</p>
                    <LinkButton to='/onboard' search={{ start: 'not-sure' }} variant='outline' size='sm'>
                        Take the quiz
                    </LinkButton>
                </div>
            )}
            {loading && (
                <p role='status' className='my-2 text-sm'>
                    Loading roster strengths…
                </p>
            )}
            {error}
            {build?.coverage === 'partial' && (
                <p role='status' className='my-2 text-sm text-muted-foreground'>
                    Some league roster stats are unavailable.
                </p>
            )}
            {build?.coverage === 'unavailable' && (
                <p role='status' className='my-2 text-sm text-muted-foreground'>
                    Yahoo returned too few comparable roster stats.
                </p>
            )}
            <Table aria-label='Saved priorities and current roster strength' className='table-fixed text-sm'>
                <TableHeader>
                    <TableRow>
                        <TableHead scope='col' className='w-12 px-0'>
                            Cat.
                        </TableHead>
                        <TableHead scope='col' className='px-0'>
                            Overlay
                        </TableHead>
                        <TableHead scope='col' className='w-[4.75rem] px-1 text-right'>
                            <span className='mr-1 inline-block h-2 w-2 rounded-xs bg-primary/25' aria-hidden='true' />
                            Weight
                        </TableHead>
                        <TableHead scope='col' className='w-[5.25rem] px-0 text-right'>
                            <span className='mr-1 inline-block h-2 w-2 rounded-xs bg-primary' aria-hidden='true' />
                            Percentile
                        </TableHead>
                    </TableRow>
                </TableHeader>
                <TableBody>
                    {rows.map(({ id, label, weight, strength }) => (
                        <TableRow key={id}>
                            <TableHead scope='row' className='h-auto py-2 pr-2 pl-0'>
                                {label}
                            </TableHead>
                            <TableCell className='px-0'>
                                <div className='relative h-6 rounded-sm bg-muted' aria-hidden='true'>
                                    {weight !== null && weight > 0 && (
                                        <div
                                            className='absolute inset-y-0 left-0 rounded-sm bg-primary/25'
                                            style={{ width: `${priorityWidth(weight)}%` }}
                                        />
                                    )}
                                    <div className='absolute inset-y-0 left-1/2 w-px bg-foreground/25' />
                                    {strength !== null && (
                                        <div
                                            className='absolute inset-y-2 left-0 min-w-0.5 rounded-xs bg-primary'
                                            style={{ width: `${strength}%` }}
                                        />
                                    )}
                                </div>
                            </TableCell>
                            <TableCell className='px-1 text-right tabular-nums'>
                                {weight === null ? '—' : formatTuner(weight)}
                            </TableCell>
                            <TableCell className='px-0 text-right tabular-nums'>
                                {strength !== null ? (
                                    Math.round(strength)
                                ) : (
                                    <>
                                        —<span className='sr-only'> {loading ? 'Loading' : 'Unavailable'}</span>
                                    </>
                                )}
                            </TableCell>
                        </TableRow>
                    ))}
                </TableBody>
            </Table>
        </section>
    );
}
