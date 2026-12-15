import {
    rosterPresetProfile,
    rosterStrategyRows,
    strengthLabel,
    type RosterPresetFit
} from '@/components/team/roster-insights';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { cn } from '@/lib/utils';
import {
    NAMED_BUILDS,
    archetypeLabel,
    formatTuner,
    type DraftProfile,
    type NamedBuildId,
    type YahooCategory,
    type YahooRosterBuild,
    type YahooRosterOpportunity
} from '@draft-duck/core';
import { useEffect, useId, useState } from 'react';

type StrategyEvidence = {
    categories: YahooCategory[];
    actual?: YahooRosterBuild;
    opportunities?: YahooRosterOpportunity[];
};

function StrategyPriority({ row }: { row: ReturnType<typeof rosterStrategyRows>[number] }) {
    const { action, priority } = row;
    const showWeight = priority.stance === 'custom' || (priority.weight > 0 && priority.weight !== 1);

    return (
        <>
            {action && action !== 'Roster strength unavailable' && (
                <span
                    className={cn(
                        'inline-block rounded-sm px-1.5 py-0.5 font-semibold whitespace-normal',
                        action === 'Improve' && 'bg-[var(--heat-bad)]',
                        action === 'Maintain' && 'bg-[var(--heat-good)]',
                        action !== 'Improve' && action !== 'Maintain' && 'bg-muted'
                    )}
                >
                    {action}
                </span>
            )}
            <span className='block text-muted-foreground'>
                {priority.label}
                {showWeight && ` · ${formatTuner(priority.weight)}×`}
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
    opportunities
}: StrategyEvidence & {
    saved: DraftProfile | null;
    preset: DraftProfile | null;
    presetName: string;
    presetLabel: 'Closest preset' | 'Preview';
}) {
    const builds = [
        { title: 'Saved build', name: saved && (archetypeLabel(saved.archetypeId) ?? 'Custom build'), profile: saved },
        { title: presetLabel, name: presetName, profile: preset }
    ].flatMap(({ title, name, profile }) => {
        if (!profile) return [];

        const rows = rosterStrategyRows(categories, profile, actual, opportunities);
        return [
            {
                title,
                name,
                firstImprovement: rows.find(({ action }) => action === 'Improve')?.category.label,
                byCategory: new Map(rows.map((row) => [row.category.id, row]))
            }
        ];
    });

    if (!builds.length || !categories.length) return null;

    return (
        <Table aria-label='Category strategy by build' className='table-fixed text-sm'>
            <TableHeader className='bg-muted'>
                <TableRow>
                    <TableHead scope='col' className='w-[27%] px-1.5 whitespace-normal sm:px-2'>
                        Category
                    </TableHead>
                    {builds.map(({ title, name, firstImprovement }) => (
                        <TableHead
                            key={title}
                            scope='col'
                            className='px-1.5 py-2 align-top whitespace-normal wrap-anywhere sm:px-2'
                        >
                            <span className='block text-muted-foreground'>{title}</span>
                            <strong className='block'>{name}</strong>
                            {firstImprovement && (
                                <span className='mt-0.5 block text-muted-foreground'>
                                    Improve first · {firstImprovement}
                                </span>
                            )}
                        </TableHead>
                    ))}
                </TableRow>
            </TableHeader>
            <TableBody>
                {categories.map((category) => {
                    const percentile = actual?.strengths[category.id] ?? null;

                    return (
                        <TableRow key={category.id}>
                            <TableHead
                                scope='row'
                                className='px-1.5 py-2 align-top whitespace-normal wrap-anywhere sm:px-2'
                            >
                                <strong className='block'>{category.label}</strong>
                                <span className='block font-normal text-muted-foreground'>
                                    {strengthLabel(percentile)}
                                </span>
                            </TableHead>
                            {builds.map(({ title, byCategory }) => {
                                const row = byCategory.get(category.id);
                                return (
                                    <TableCell
                                        key={title}
                                        className='px-1.5 align-top whitespace-normal wrap-anywhere sm:px-2'
                                    >
                                        {row && <StrategyPriority row={row} />}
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
    profile,
    hasSavedBuild,
    presetFit,
    loading,
    ...evidence
}: StrategyEvidence & { profile: DraftProfile; hasSavedBuild: boolean; presetFit: RosterPresetFit; loading: boolean }) {
    const [selected, setSelected] = useState<NamedBuildId | null>(null);
    const selectId = useId();
    const { winners } = presetFit;
    const [first] = winners;
    const tied = winners.length > 1;
    const validSelection = selected !== null && winners.includes(selected);
    let presetId = first ?? null;
    if (tied) presetId = validSelection ? selected : null;

    useEffect(() => {
        if (selected && (!validSelection || !tied)) setSelected(null);
    }, [selected, tied, validSelection]);

    const preset = presetId ? rosterPresetProfile(profile, presetId) : null;
    const presetName = presetId ? NAMED_BUILDS[presetId].label : '';

    return (
        <section aria-labelledby='roster-strategy-title' className='panel-surface panel-inset grid min-w-0 gap-2 py-3'>
            <h3 id='roster-strategy-title' className='panel-title'>
                Category strategy
            </h3>
            {tied && (
                <div className='grid gap-1'>
                    <label htmlFor={selectId} className='text-sm font-medium'>
                        Choose a tied closest preset
                    </label>
                    <select
                        id={selectId}
                        className='min-h-11 w-fit max-w-full rounded-lg border border-input bg-card py-2 pr-10 pl-3 text-base'
                        value={validSelection ? (selected ?? '') : ''}
                        onChange={(event) => setSelected(winners.find((id) => id === event.target.value) ?? null)}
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
                    {loading ? 'Comparing presets…' : 'Closest preset unavailable.'}
                </p>
            )}
            <RosterStrategyComparison
                {...evidence}
                saved={hasSavedBuild ? profile : null}
                preset={preset}
                presetName={presetName}
                presetLabel='Closest preset'
            />
        </section>
    );
}
