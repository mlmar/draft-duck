import { cn } from '@/shared/utils';
import { namedBuildHelper, type CatKey, type WalkChoice, type WalkChoiceId } from '@draft-duck/core';

type WalkChoiceCardsProps = {
    left: WalkChoice;
    right: WalkChoice;
    enabledCats: readonly CatKey[];
    selected?: WalkChoiceId | null;
    onPick: (side: WalkChoiceId) => void;
};

// Two answers sit side by side on desktop and retain their stacked phone layout.
export function WalkChoiceCards({ left, right, enabledCats, selected, onPick }: WalkChoiceCardsProps) {
    return (
        <div className='grid gap-2 sm:grid-cols-2'>
            <WalkCard
                choice={left}
                cue={namedBuildHelper(left.toward, enabledCats)}
                pressed={selected === 'left'}
                onPick={onPick}
            />
            <WalkCard
                choice={right}
                cue={namedBuildHelper(right.toward, enabledCats)}
                pressed={selected === 'right'}
                onPick={onPick}
            />
        </div>
    );
}

function WalkCard({
    choice,
    cue,
    pressed,
    onPick
}: {
    choice: WalkChoice;
    cue: string;
    pressed: boolean;
    onPick: (side: WalkChoiceId) => void;
}) {
    return (
        <button
            type='button'
            aria-pressed={pressed}
            onClick={() => onPick(choice.id)}
            className={cn(
                'flex h-auto min-h-18 flex-col items-start justify-center gap-1 rounded-lg border-border bg-card px-4 py-3 text-left text-foreground whitespace-normal hover:border-primary hover:bg-secondary',
                'focus-visible:ring-3 focus-visible:ring-ring/50',
                pressed && 'opacity-90'
            )}
        >
            <span className='text-base font-semibold'>{choice.label}</span>
            {cue && <span className='text-sm leading-snug text-muted-foreground'>{cue}</span>}
        </button>
    );
}
