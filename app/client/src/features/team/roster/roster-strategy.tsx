import { orderedLeagueCategories } from '@/shared/categories/category-order';
import { StatPlaceholder } from '@/features/team/workspace/league-loading';
import {
    rosterPresetProfile,
    rosterStrategyRows,
    strengthLabel,
    type RosterPresetFit
} from '@/features/team/roster/roster-insights';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/shared/ui/table';
import { cn } from '@/shared/utils';
import {
    NAMED_BUILDS,
    archetypeLabel,
    formatTuner,
    ordinal,
    type DraftProfile,
    type NamedBuildId,
    type YahooCategory,
    type YahooRosterBuild,
    type YahooRosterOpportunity
} from '@draft-duck/core';
import { useId, type Ref } from 'react';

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

export function RosterStrategyComparison({
    saved,
    preset,
    presetName,
    presetLabel,
    categories,
    actual,
    opportunities,
    userTeamKey,
    loading
}: StrategyEvidence & {
    saved: DraftProfile | null;
    preset: DraftProfile | null;
    presetName: string;
    presetLabel: 'Best fit' | 'Preview';
    userTeamKey?: string;
    loading?: boolean;
}) {
    const showRosterColumn = presetLabel === 'Best fit';
    const builds = [
        { title: 'Saved build', name: saved && (archetypeLabel(saved.archetypeId) ?? 'Custom build'), profile: saved },
        { title: presetLabel, name: presetName, profile: preset }
    ].flatMap(({ title, name, profile }) => {
        // Best fit stays in place while presets load or the manager resolves a tie.
        if (!profile && title !== 'Best fit') return [];

        const rows = profile ? rosterStrategyRows(categories, profile, actual, opportunities) : [];
        return [
            {
                title,
                name,
                firstImprovement: rows.find(({ actionId }) => actionId === 'improve')?.category.label,
                byCategory: new Map(rows.map((row) => [row.category.id, row]))
            }
        ];
    });

    if (!categories.length || (!showRosterColumn && !builds.length)) return null;

    return (
        <Table aria-label='Category strategy by build' aria-busy={loading} className='table-fixed text-sm'>
            <TableHeader className='bg-muted'>
                <TableRow>
                    <TableHead
                        scope='col'
                        className={cn('w-[27%] px-1.5 whitespace-normal sm:px-2', showRosterColumn && 'md:w-auto')}
                    >
                        Category
                    </TableHead>
                    {showRosterColumn && (
                        <TableHead scope='col' className='hidden w-[23%] px-2 whitespace-normal md:table-cell'>
                            Your roster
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
                    const strength = (
                        <RosterStrength
                            build={actual}
                            categoryId={category.id}
                            userTeamKey={userTeamKey}
                            loading={loading}
                        />
                    );

                    return (
                        <TableRow key={category.id}>
                            <TableHead
                                scope='row'
                                className='px-1.5 py-2 align-top whitespace-normal wrap-anywhere sm:px-2'
                            >
                                <strong className='block'>{category.label}</strong>
                                <span className={cn('block font-normal', showRosterColumn && 'md:hidden')}>
                                    {showRosterColumn && <span className='sr-only'>Your roster </span>}
                                    {strength}
                                </span>
                            </TableHead>
                            {showRosterColumn && (
                                <TableCell className='hidden px-2 align-top whitespace-normal wrap-anywhere md:table-cell'>
                                    {strength}
                                </TableCell>
                            )}
                            {builds.map(({ title, byCategory }) => {
                                const row = byCategory.get(category.id);
                                return (
                                    <TableCell
                                        key={title}
                                        className='px-1.5 align-top whitespace-normal wrap-anywhere sm:px-2'
                                    >
                                        {row && <StrategyPriority row={row} />}
                                        {!row && loading && <StatPlaceholder />}
                                        {!row && !loading && '—'}
                                    </TableCell>
                                );
                            })}
                        </TableRow>
                    );
                })}
            </TableBody>
        </Table>
    );
}

export function RosterStrategy({
    headingRef,
    profile,
    hasSavedBuild,
    presetFit,
    selected,
    onSelect,
    loading,
    ...evidence
}: StrategyEvidence & {
    profile: DraftProfile;
    hasSavedBuild: boolean;
    headingRef: Ref<HTMLHeadingElement>;
    presetFit: RosterPresetFit;
    selected: NamedBuildId | null;
    onSelect: (id: NamedBuildId | null) => void;
    userTeamKey: string;
    loading: boolean;
}) {
    const selectId = useId();
    const { winners } = presetFit;
    const [first] = winners;
    const tied = winners.length > 1;
    const validSelection = selected !== null && winners.includes(selected);
    let presetId = first ?? null;
    if (tied) presetId = validSelection ? selected : null;

    const preset = presetId ? rosterPresetProfile(profile, presetId) : null;
    const presetName = presetId ? NAMED_BUILDS[presetId].label : '';

    return (
        <section aria-labelledby='roster-strategy-title' className='panel-surface panel-inset grid min-w-0 gap-2 py-3'>
            <h3
                ref={headingRef}
                tabIndex={-1}
                id='roster-strategy-title'
                className='panel-title scroll-mt-[calc(var(--league-toolbar-bottom)_+_1rem)]'
            >
                Category strategy
            </h3>
            <p className='m-0 text-sm text-muted-foreground'>
                Best fit is the preset that best matches your roster’s strengths. Strong and Weak mark the top and
                bottom thirds of the league.
            </p>
            {tied && (
                <div className='grid gap-1'>
                    <label htmlFor={selectId} className='text-sm font-medium'>
                        Several presets tie for best fit. Choose one to compare.
                    </label>
                    <select
                        id={selectId}
                        className='min-h-11 w-fit max-w-full rounded-lg border border-input bg-card py-2 pr-10 pl-3 text-base'
                        value={validSelection ? (selected ?? '') : ''}
                        onChange={(event) => onSelect(winners.find((id) => id === event.target.value) ?? null)}
                    >
                        <option value=''>Select a preset</option>
                        {winners.map((id) => (
                            <option key={id} value={id}>
                                {NAMED_BUILDS[id].label}
                            </option>
                        ))}
                    </select>
                </div>
            )}
            {!tied && !preset && (
                <p role='status' className='m-0 text-sm text-muted-foreground'>
                    {loading ? 'Comparing presets…' : 'Best fit unavailable.'}
                </p>
            )}
            {evidence.actual?.coverage === 'partial' && (
                <p className='m-0 text-sm text-muted-foreground'>Ranks use teams with available Yahoo stats.</p>
            )}
            <RosterStrategyComparison
                {...evidence}
                loading={loading}
                saved={hasSavedBuild ? profile : null}
                preset={preset}
                presetName={tied && !preset ? 'Choose a preset' : presetName}
                presetLabel='Best fit'
            />
        </section>
    );
}
