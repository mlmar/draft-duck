import {
    yahooPlayerStrengths,
    type DraftProfile,
    type YahooCategory,
    type YahooLabPlayerSample,
    type YahooValues
} from '@draft-duck/core';
import { Star } from 'lucide-react';

type PlayerStrengthsProps = {
    sample?: YahooLabPlayerSample;
    included: boolean;
    categories: YahooCategory[];
    rates?: YahooValues;
    profile: DraftProfile | null;
    loading: boolean;
};

export function PlayerStrengths({ sample, included, categories, rates, profile, loading }: PlayerStrengthsProps) {
    let status = 'Stats unavailable';
    if (!included) status = 'Outside comparison';
    else if (loading) status = 'Loading stats…';
    else if (sample?.status === 'no-games') status = 'No games played';
    else if (sample?.status === 'ready' && rates) {
        const strengths = yahooPlayerStrengths(categories, sample.production, rates, profile);
        if (strengths?.length) {
            return (
                <div className='flex flex-wrap gap-x-3 gap-y-1 text-sm font-medium'>
                    {strengths.map(({ category, priority }) => (
                        <span
                            key={category.id}
                            className={
                                priority ? 'inline-flex items-center gap-1 font-semibold text-primary' : undefined
                            }
                        >
                            {priority && (
                                <>
                                    <Star className='size-3.5 fill-current' aria-hidden='true' />
                                    <span className='sr-only'>Build priority </span>
                                </>
                            )}
                            {category.label}
                        </span>
                    ))}
                </div>
            );
        }

        if (strengths) status = 'No standout categories';
    }

    return <span className='text-sm text-muted-foreground'>{status}</span>;
}
