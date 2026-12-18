import { ChoiceRow } from '@/features/draft/settings/choice-row';
import type { BuildEditorProps } from '@/build/model/build-draft';
import { Button } from '@/shared/ui/button';
import { Input } from '@/shared/ui/input';
import { Label } from '@/shared/ui/label';
import { STANDARD_LEAGUE_SIZES, setDraftSlot, setLeagueSize } from '@/build/model/build-draft';
import { LEAGUE_SIZE_MAX, LEAGUE_SIZE_MIN } from '@draft-duck/core';

// League size, rounds, snake/linear, and pick slot on one screen. Slot is a lens, not a ranker input.

const LEAGUE_SIZES = STANDARD_LEAGUE_SIZES.map((value) => ({
    value,
    label: `${value} teams`
}));

const DRAFT_TYPES = [
    { value: 'snake' as const, label: 'Snake', description: 'Pick order flips each round' },
    { value: 'linear' as const, label: 'Linear', description: 'Same order every round' }
];

const OTHER_DEFAULT_SIZE = 16;

export function LeagueSettings({ value, onChange }: BuildEditorProps) {
    const isOtherSize = !(STANDARD_LEAGUE_SIZES as readonly number[]).includes(value.leagueSize);
    const slotOptions = Array.from({ length: value.leagueSize }, (_, index) => {
        const slot = index + 1;
        return { value: slot, label: String(slot) };
    });

    return (
        <div className='grid gap-8'>
            <div className='grid gap-2'>
                <p className='mb-0 font-medium'>League size</p>
                <div className='grid grid-cols-2 gap-2 [&_button]:w-full'>
                    <ChoiceRow
                        className='contents'
                        value={isOtherSize ? undefined : value.leagueSize}
                        options={LEAGUE_SIZES}
                        onChange={(leagueSize) => onChange(setLeagueSize(value, leagueSize))}
                    />
                    <Button
                        type='button'
                        variant={isOtherSize ? 'default' : 'outline'}
                        aria-pressed={isOtherSize}
                        className='col-span-2'
                        onClick={() => {
                            if (isOtherSize) return;
                            onChange(setLeagueSize(value, OTHER_DEFAULT_SIZE));
                        }}
                    >
                        Other
                    </Button>
                </div>
                {isOtherSize ? (
                    <div className='grid gap-2'>
                        <Label htmlFor='league-size-other'>Teams</Label>
                        <Input
                            id='league-size-other'
                            type='number'
                            min={LEAGUE_SIZE_MIN}
                            max={LEAGUE_SIZE_MAX}
                            step={2}
                            value={value.leagueSize}
                            onChange={(event) => {
                                const next = Number.parseInt(event.target.value, 10);
                                if (!Number.isFinite(next)) return;
                                onChange(setLeagueSize(value, next));
                            }}
                        />
                        <p className='mb-0 text-muted-foreground'>even numbers only</p>
                    </div>
                ) : null}
            </div>
            <div className='grid gap-2'>
                <Label htmlFor='draft-rounds'>Rounds</Label>
                <Input
                    id='draft-rounds'
                    type='number'
                    min={1}
                    step={1}
                    // 0 is invalid. Show empty so clearing does not leave a leading zero.
                    value={value.draftRounds || ''}
                    onChange={(event) =>
                        onChange({ ...value, draftRounds: Number.parseInt(event.target.value, 10) || 0 })
                    }
                />
            </div>
            <div className='grid gap-2'>
                <p className='mb-0 font-medium'>Draft type</p>
                <ChoiceRow
                    className='[&]:grid [&]:grid-cols-1 [&>button]:w-full'
                    value={value.draftType}
                    options={DRAFT_TYPES}
                    onChange={(draftType) => onChange({ ...value, draftType })}
                />
            </div>
            <div className='grid gap-2'>
                <p className='mb-0 font-medium'>Your pick</p>
                <select
                    id='draft-slot'
                    className='h-11 w-full rounded-lg border border-input bg-transparent pl-3 pr-10 text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50'
                    value={value.draftSlot ?? ''}
                    onChange={(event) => onChange(setDraftSlot(value, Number.parseInt(event.target.value, 10) || 0))}
                >
                    <option value=''>None</option>
                    {slotOptions.map((option) => (
                        <option key={option.value} value={option.value}>
                            {option.label}
                        </option>
                    ))}
                </select>
            </div>
        </div>
    );
}
