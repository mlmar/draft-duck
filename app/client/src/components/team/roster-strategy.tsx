import { rosterPresetProfile, rosterStrategyRows, type RosterPresetFit } from '@/components/team/roster-insights';
import {
    NAMED_BUILDS,
    formatTuner,
    ordinal,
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

function BuildStrategy({
    title,
    profile,
    categories,
    actual,
    opportunities
}: StrategyEvidence & { title: string; profile: DraftProfile | null }) {
    const rows = profile ? rosterStrategyRows(categories, profile, actual, opportunities) : [];

    return (
        <div className='min-w-0 rounded-lg border border-border bg-card px-3'>
            <p className='my-2 text-sm font-semibold'>{title}</p>
            {rows.length > 0 && (
                <dl className='m-0 divide-y divide-border border-t border-border text-sm'>
                    {rows.map(({ category, priority, percentile, strength, action }) => (
                        <div key={category.id} className='grid grid-cols-[minmax(2.75rem,auto)_1fr] gap-x-2 py-2'>
                            <dt className='font-semibold'>{category.label}</dt>
                            <dd className='m-0 min-w-0'>
                                <span className='block'>
                                    {priority.label}
                                    {(priority.weight > 0 || priority.stance === 'custom') && (
                                        <span className='text-muted-foreground'>
                                            {' '}
                                            · {formatTuner(priority.weight)} weight
                                        </span>
                                    )}
                                    {action && <span> · {action}</span>}
                                </span>
                                {percentile !== null && (
                                    <span className='block text-muted-foreground'>
                                        {ordinal(Math.round(percentile))} percentile · {strength}
                                    </span>
                                )}
                            </dd>
                        </div>
                    ))}
                </dl>
            )}
        </div>
    );
}

export function RosterStrategyComparison({
    preferred,
    preset,
    presetTitle,
    ...evidence
}: StrategyEvidence & {
    preferred: DraftProfile | null;
    preset: DraftProfile | null;
    presetTitle: string;
}) {
    return (
        <div className='grid min-w-0 gap-2 sm:grid-cols-2'>
            <BuildStrategy
                title={preferred ? 'Preferred build' : 'No preferred build'}
                profile={preferred}
                {...evidence}
            />
            <BuildStrategy title={presetTitle} profile={preset} {...evidence} />
        </div>
    );
}

export function RosterStrategy({
    profile,
    hasSavedBuild,
    presetFit,
    ...evidence
}: StrategyEvidence & { profile: DraftProfile; hasSavedBuild: boolean; presetFit: RosterPresetFit }) {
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
    let presetTitle = tied ? 'Select a closest preset to compare' : 'Closest preset unavailable';
    if (presetId) presetTitle = `Closest preset · ${NAMED_BUILDS[presetId].label}`;

    return (
        <details className='panel-surface panel-inset min-w-0'>
            <summary className='cursor-pointer py-3 font-semibold'>Category strategy</summary>
            <div className='grid gap-3 pb-3'>
                {tied && (
                    <div className='grid gap-1'>
                        <label htmlFor={selectId} className='text-sm font-medium'>
                            Choose a tied closest preset
                        </label>
                        <select
                            id={selectId}
                            className='min-h-11 w-fit max-w-full rounded-lg border border-input bg-card px-3 text-base'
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
                <RosterStrategyComparison
                    {...evidence}
                    preferred={hasSavedBuild ? profile : null}
                    preset={preset}
                    presetTitle={presetTitle}
                />
            </div>
        </details>
    );
}
