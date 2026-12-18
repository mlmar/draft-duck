import { yahooPlayerImpact, type YahooCategory, type YahooLabPlayerSample, type YahooValues } from '@draft-duck/core';
import { ArrowDown, ArrowUp } from 'lucide-react';
import { cn } from '@/shared/utils';
import { StatPlaceholder } from '../workspace/league-loading';

type PlayerImpactProps = {
    sample?: YahooLabPlayerSample;
    included: boolean;
    categories: YahooCategory[];
    rates?: YahooValues;
    priorityIds: ReadonlySet<string>;
    loading: boolean;
    stacked?: boolean;
};

function PriorityIndicator({ category, hurts = false }: { category: YahooCategory; hurts?: boolean }) {
    const Arrow = hurts ? ArrowDown : ArrowUp;
    const background = hurts ? 'bg-[var(--heat-bad)]' : 'bg-[var(--heat-good)]';
    const color = hurts ? 'text-[var(--strength-bad)]' : 'text-[var(--strength-good)]';

    return (
        <span className={`inline-flex items-center gap-0.5 rounded-sm px-1.5 py-0.5 font-semibold ${background}`}>
            <Arrow className={`size-4 shrink-0 ${color}`} aria-hidden='true' />
            <span className='sr-only'>{hurts ? 'Hurts build priority' : 'Helps build priority'} </span>
            {category.label}
        </span>
    );
}

export function PlayerImpact({
    sample,
    included,
    categories,
    rates,
    priorityIds,
    loading,
    stacked = false
}: PlayerImpactProps) {
    const muted = 'text-sm text-muted-foreground';
    const emptyColumn = stacked ? 'hidden' : 'hidden md:flex';

    if (!included) return <span className={muted}>Outside comparison</span>;

    if (loading) {
        return (
            <>
                <span className={muted}>
                    <span className='sr-only'>Loading stats</span>
                    <StatPlaceholder />
                </span>
                {priorityIds.size > 0 && (
                    <span>
                        <StatPlaceholder />
                    </span>
                )}
            </>
        );
    }

    if (sample?.status === 'no-games') return <span className={muted}>No games played</span>;

    const impact =
        sample?.status === 'ready' && rates
            ? yahooPlayerImpact(categories, sample.production, rates, priorityIds)
            : null;
    if (!impact) return <span className={muted}>Stats unavailable</span>;

    const { strengths, weaknesses, unavailablePriorities } = impact;
    const onlyWeaknesses = strengths.length === 0 && weaknesses.length > 0;
    const noWeaknesses = weaknesses.length === 0 && unavailablePriorities.length === 0;

    return (
        <>
            <div
                className={cn('flex flex-wrap items-center gap-1.5 text-sm font-medium', onlyWeaknesses && emptyColumn)}
            >
                <span className='sr-only'>Strengths</span>
                {strengths.length === 0 && <span className={muted}>No standout categories</span>}
                {strengths.map(({ category, priority }) =>
                    priority ? (
                        <PriorityIndicator key={category.id} category={category} />
                    ) : (
                        <span key={category.id}>{category.label}</span>
                    )
                )}
            </div>
            {priorityIds.size > 0 && (
                <div className={cn('flex flex-wrap items-center gap-1.5 text-sm', noWeaknesses && emptyColumn)}>
                    <span className='sr-only'>Hurts build</span>
                    {noWeaknesses && <span className={muted}>—</span>}
                    {weaknesses.map((category) => (
                        <PriorityIndicator key={category.id} category={category} hurts />
                    ))}
                    {unavailablePriorities.length > 0 && (
                        <span className={muted}>
                            {unavailablePriorities.map(({ label }) => label).join(', ')} unavailable
                        </span>
                    )}
                </div>
            )}
        </>
    );
}
