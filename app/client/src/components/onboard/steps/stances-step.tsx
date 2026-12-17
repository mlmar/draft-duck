import { orderedCats } from '@/lib/category-order';
import type { QuizStepProps } from '@/components/onboard/step-types';
import { setCatStance } from '@/lib/quiz';
import { CAT_LABELS, type CatStance } from '@draft-duck/core';
import { useId } from 'react';
import { cn } from '@/lib/utils';

const STANCES: { value: Exclude<CatStance, 'custom'>; label: string }[] = [
    { value: 'punt', label: 'Punt' },
    { value: 'neutral', label: 'Neutral' },
    { value: 'need', label: 'Need' }
];

// Three-segment bar. Custom is empty selection plus a label, not a fourth radio.
export function StanceBar({ value, onChange }: QuizStepProps) {
    const groupId = useId();

    return (
        <div className='divide-y divide-border'>
            {orderedCats(value.enabledCats).map((cat) => {
                const selected = value.stances[cat] ?? 'neutral';
                const isCustom = selected === 'custom';
                return (
                    <div key={cat} className='grid grid-cols-[3rem_minmax(0,1fr)] items-center gap-2 py-1'>
                        <p className='mb-0 text-sm font-medium'>
                            {CAT_LABELS[cat]}
                            {isCustom ? (
                                <span className='block text-sm font-normal text-muted-foreground'> Custom</span>
                            ) : null}
                        </p>
                        <div
                            role='radiogroup'
                            aria-label={`${CAT_LABELS[cat]} stance`}
                            className='grid grid-cols-3 rounded-lg border border-border p-0.5'
                        >
                            {STANCES.map((stance) => {
                                const isSelected = !isCustom && selected === stance.value;
                                return (
                                    <label key={stance.value} className='relative'>
                                        <input
                                            className='peer sr-only'
                                            type='radio'
                                            name={`${groupId}-${cat}`}
                                            value={stance.value}
                                            checked={isSelected}
                                            onChange={() => onChange(setCatStance(value, cat, stance.value))}
                                        />
                                        <span
                                            className={cn(
                                                'flex h-11 cursor-pointer items-center justify-center rounded-md px-1 text-sm peer-focus-visible:ring-[3px] peer-focus-visible:ring-ring/50',
                                                isSelected &&
                                                    stance.value === 'punt' &&
                                                    'bg-muted text-muted-foreground',
                                                isSelected &&
                                                    stance.value !== 'punt' &&
                                                    'bg-primary text-primary-foreground',
                                                !isSelected && 'text-muted-foreground hover:bg-muted/60'
                                            )}
                                        >
                                            {stance.label}
                                        </span>
                                    </label>
                                );
                            })}
                        </div>
                    </div>
                );
            })}
        </div>
    );
}

export function StancesStep({ value, onChange }: QuizStepProps) {
    return <StanceBar value={value} onChange={onChange} />;
}
