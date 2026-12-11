import { fitLabel, priorityLabels, strengthLabel, type RosterFit } from '@/components/team/roster-insights';
import type { BuildImpact } from '@/components/team/build-impact';
import { LeagueStatus, StatPlaceholder } from '@/components/team/league-loading';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { formatTuner, ordinal, profileWeight } from '@draft-duck/core';
import type { DraftProfile, YahooCategory, YahooRosterBuild } from '@draft-duck/core';
import { statDelta } from '@/lib/format-stats';
import { cn } from 'cn';
import type { ReactNode } from 'react';

type RosterBuildComparisonProps = {
    categories: YahooCategory[];
    profile: DraftProfile;
    userTeamKey: string;
    actual?: YahooRosterBuild;
    scenario?: YahooRosterBuild;
    actualFit: RosterFit;
    scenarioFit?: RosterFit;
    fitComparable: boolean;
    impact?: BuildImpact;
    loading: boolean;
};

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
    const comparableTeams = build?.ranks.filter((row) => row.categoryId === categoryId).length;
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
                    <span className='ml-1 text-sm font-normal text-muted-foreground tabular-nums '>
                        {ordinal(rank)} of {comparableTeams}
                    </span>
                )}
            </span>
            {change && (
                <span
                    className={cn(
                        'block text-sm font-medium tabular-nums',
                        change.direction === 'improved'
                            ? 'text-[color-mix(in_srgb,var(--strength-good)_80%,var(--foreground))]'
                            : 'text-[color-mix(in_srgb,var(--strength-bad)_80%,var(--foreground))]'
                    )}
                >
                    {change.delta}
                    <span className='sr-only'> {change.direction}</span>
                </span>
            )}
        </TableCell>
    );
}

export function RosterBuildChart({ headingId, ...comparison }: RosterBuildComparisonProps & { headingId: string }) {
    return (
        <section className='min-w-0 panel-inset py-3' aria-labelledby={headingId}>
            <h3 id={headingId} tabIndex={-1} className='panel-title scroll-mt-24 lg:scroll-mt-4'>
                Build fit
            </h3>
            <RosterBuildComparison {...comparison} />
        </section>
    );
}

export function RosterBuildComparison({
    categories,
    profile,
    userTeamKey,
    actual,
    scenario,
    actualFit,
    scenarioFit,
    fitComparable,
    impact,
    loading
}: RosterBuildComparisonProps) {
    const rows = categories.flatMap(({ id, key, label }) => {
        if (!key) return [];

        const stance = profile.enabledCats.includes(key) ? (profile.stances[key] ?? 'neutral') : null;
        const weight = stance === 'custom' ? formatTuner(profileWeight(profile, key)) : null;

        return [{ id, label, stance, weight }];
    });

    let notice: ReactNode;
    if (loading) {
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

    if (rows.length === 0) {
        return (
            <p className='mt-1 mb-0 text-sm text-muted-foreground'>
                Yahoo didn’t return categories we can compare with your build.
            </p>
        );
    }

    const fitChange =
        fitComparable && actualFit.score !== null && scenarioFit?.score != null
            ? Math.round(scenarioFit.score) - Math.round(actualFit.score)
            : null;

    return (
        <>
            <p className='mt-1 mb-2 text-sm text-muted-foreground'>
                Current roster rates · Rank denominators count teams with available stats.
            </p>
            {scenarioFit && (
                <div className='mb-3 grid gap-1 border-y border-border py-2 text-sm' aria-live='polite'>
                    <span>
                        Actual roster · <strong>{fitLabel(actualFit)}</strong>
                    </span>
                    <span>
                        Scenario roster · <strong>{fitLabel(scenarioFit)}</strong>
                    </span>
                    {fitChange !== null && (
                        <span>
                            {fitChange === 0 ? 'No overall fit change' : `${statDelta(fitChange)} overall fit points`}
                        </span>
                    )}
                    {!fitComparable && (
                        <span className='text-muted-foreground'>
                            Fit change unavailable without matching category and peer coverage.
                        </span>
                    )}
                </div>
            )}
            <LeagueStatus>{notice}</LeagueStatus>
            <Table
                containerLabel='Saved priorities, actual roster, and scenario'
                aria-busy={loading}
                containerClassName='panel-surface'
                className='table-fixed text-sm'
            >
                <colgroup>
                    <col className='w-11 sm:w-16' />
                    <col />
                    <col />
                    <col />
                </colgroup>
                <TableHeader className='bg-muted'>
                    <TableRow>
                        <TableHead scope='col' className='px-2'>
                            Cat.
                        </TableHead>
                        <TableHead scope='col' className='px-2 whitespace-normal max-md:py-1'>
                            Saved priority
                        </TableHead>
                        <TableHead scope='col' className='px-2 whitespace-normal max-md:py-1'>
                            Actual roster
                        </TableHead>
                        <TableHead scope='col' className='px-2 whitespace-normal max-md:py-1'>
                            Scenario
                        </TableHead>
                    </TableRow>
                </TableHeader>
                <TableBody>
                    {rows.map(({ id, label, stance, weight }) => (
                        <TableRow key={id}>
                            <TableHead scope='row' className='h-auto py-1.5 pr-1 pl-2 whitespace-normal wrap-anywhere'>
                                {label}
                            </TableHead>
                            <TableCell className='px-2 py-1.5 whitespace-normal'>
                                {stance ? priorityLabels[stance] : 'Outside build'}
                                {weight !== null && (
                                    <span className='block text-sm text-muted-foreground tabular-nums'>
                                        Weight {weight}
                                    </span>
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
    );
}
