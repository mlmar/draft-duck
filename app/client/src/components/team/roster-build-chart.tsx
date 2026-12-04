import type { BuildImpact } from '@/components/team/build-impact';
import { LeagueStatus, StatPlaceholder } from '@/components/team/league-loading';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { formatTuner, ordinal, profileWeight } from '@draft-duck/core';
import type { CatStance, DraftProfile, YahooCategory, YahooRosterBuild } from '@draft-duck/core';
import { cn } from 'cn';
import type { ReactNode } from 'react';

type RosterBuildChartProps = {
    headingId: string;
    categories: YahooCategory[];
    profile: DraftProfile;
    userTeamKey: string;
    actual?: YahooRosterBuild;
    scenario?: YahooRosterBuild;
    impact?: BuildImpact;
    loading: boolean;
    error?: ReactNode;
};

const priorityLabels: Record<CatStance, string> = { need: 'Need', neutral: 'Neutral', punt: 'Punt', custom: 'Custom' };

function strengthLabel(percentile: number | null) {
    if (percentile === null) return 'Unavailable';
    if (percentile >= 200 / 3) return 'Strong';
    if (percentile <= 100 / 3) return 'Weak';
    return 'Middle';
}

function StrengthCell({
    build,
    categoryId,
    userTeamKey,
    needsCategory,
    loading,
    inactive,
    impact
}: {
    build?: YahooRosterBuild;
    categoryId: string;
    userTeamKey: string;
    needsCategory: boolean;
    loading?: boolean;
    inactive?: boolean;
    impact?: BuildImpact;
}) {
    const percentile = build?.strengths[categoryId] ?? null;
    const strength = strengthLabel(percentile);
    const rank = build?.ranks.find((row) => row.categoryId === categoryId && row.teamKey === userTeamKey)?.rank;
    const weakNeed = strength === 'Weak' && needsCategory;
    const change = impact?.changes.get(categoryId);

    let label: ReactNode = strength;
    if (loading) label = <StatPlaceholder />;
    else if (inactive || percentile === null) {
        label = (
            <>
                <span aria-hidden='true'>—</span>
                <span className='sr-only'>{inactive ? 'No scenario' : 'Unavailable'}</span>
            </>
        );
    }

    return (
        <TableCell className={cn('px-2 py-1.5 whitespace-normal', weakNeed && 'bg-[var(--heat-bad)]')}>
            <span
                className={cn('block min-h-5 leading-5', percentile === null ? 'text-muted-foreground' : 'font-medium')}
            >
                {label}
                {weakNeed && <span className='sr-only'> for your build</span>}
                {rank !== undefined && percentile !== null && (
                    <span className='ml-1 text-xs font-normal text-muted-foreground tabular-nums'>{ordinal(rank)}</span>
                )}
            </span>
            <span className='block min-h-4 text-xs leading-4 tabular-nums'>
                {change && (
                    <span
                        className={cn(
                            'font-medium',
                            change.direction === 'improved'
                                ? 'text-[color-mix(in_srgb,var(--strength-good)_80%,var(--foreground))]'
                                : 'text-[color-mix(in_srgb,var(--strength-bad)_80%,var(--foreground))]'
                        )}
                    >
                        {change.delta}
                        <span className='sr-only'> {change.direction}</span>
                    </span>
                )}
            </span>
        </TableCell>
    );
}

export function RosterBuildChart({
    headingId,
    categories,
    profile,
    userTeamKey,
    actual,
    scenario,
    impact,
    loading,
    error
}: RosterBuildChartProps) {
    const rows = categories.flatMap(({ id, key, label }) => {
        if (!key) return [];

        const stance = profile.enabledCats.includes(key) ? (profile.stances[key] ?? 'neutral') : null;
        const weight = stance === 'custom' ? formatTuner(profileWeight(profile, key)) : null;

        return [{ id, label, stance, weight }];
    });

    let notice: ReactNode;
    if (error) {
        notice = error;
    } else if (loading) {
        notice = (
            <p role='status' className='m-0 text-sm'>
                Loading roster strengths…
            </p>
        );
    } else if (scenario && scenario !== actual && scenario.coverage !== 'complete') {
        notice = (
            <p role='status' className='m-0 text-sm'>
                Some scenario categories use incomplete Yahoo stats.
            </p>
        );
    } else if (actual?.coverage === 'partial') {
        notice = (
            <p role='status' className='m-0 text-sm'>
                Ranks use the teams with available Yahoo stats.
            </p>
        );
    } else if (!actual || actual.coverage === 'unavailable') {
        notice = (
            <p role='status' className='m-0 text-sm'>
                Yahoo roster strengths are unavailable.
            </p>
        );
    } else {
        notice = <p className='m-0 text-sm'>Strong and Weak mark the top and bottom third of the league.</p>;
    }

    return (
        <section className='min-w-0 px-4 py-3 sm:px-5' aria-labelledby={headingId}>
            <h3 id={headingId} tabIndex={-1} className='m-0 scroll-mt-24 text-lg font-semibold lg:scroll-mt-4'>
                Build fit
            </h3>
            {rows.length === 0 ? (
                <p className='mt-1 mb-0 text-sm text-muted-foreground'>
                    Yahoo didn’t return categories we can compare with your build.
                </p>
            ) : (
                <>
                    <LeagueStatus>{notice}</LeagueStatus>
                    <Table
                        aria-label='Saved priorities, actual roster, and scenario'
                        aria-busy={loading}
                        className='table-fixed text-sm'
                    >
                        <colgroup>
                            <col className='w-11 sm:w-16' />
                            <col />
                            <col />
                            <col />
                        </colgroup>
                        <TableHeader>
                            <TableRow>
                                <TableHead scope='col' className='p-0'>
                                    Cat.
                                </TableHead>
                                <TableHead scope='col' className='px-2 whitespace-normal'>
                                    Saved priority
                                </TableHead>
                                <TableHead scope='col' className='px-2 whitespace-normal'>
                                    Actual roster
                                </TableHead>
                                <TableHead scope='col' className='px-2 whitespace-normal'>
                                    Scenario
                                </TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {rows.map(({ id, label, stance, weight }) => (
                                <TableRow key={id}>
                                    <TableHead
                                        scope='row'
                                        className='h-auto py-1.5 pr-1 pl-0 whitespace-normal wrap-anywhere'
                                    >
                                        {label}
                                    </TableHead>
                                    <TableCell className='px-2 py-1.5 whitespace-normal'>
                                        {stance ? priorityLabels[stance] : 'Outside build'}
                                        {weight !== null && (
                                            <span className='block text-xs text-muted-foreground'>Weight {weight}</span>
                                        )}
                                    </TableCell>
                                    <StrengthCell
                                        build={actual}
                                        categoryId={id}
                                        userTeamKey={userTeamKey}
                                        needsCategory={stance === 'need'}
                                        loading={loading}
                                    />
                                    <StrengthCell
                                        build={scenario}
                                        categoryId={id}
                                        userTeamKey={userTeamKey}
                                        needsCategory={stance === 'need'}
                                        inactive={!scenario}
                                        impact={impact}
                                    />
                                </TableRow>
                            ))}
                        </TableBody>
                    </Table>
                </>
            )}
        </section>
    );
}
