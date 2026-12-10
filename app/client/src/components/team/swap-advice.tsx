import { Button } from '@/components/ui/button';
import { isPercent, shortDate, statDelta } from '@/lib/format-stats';
import type { YahooAnalysisView, YahooCategory, YahooCategoryChange, YahooRecommendations } from '@draft-duck/core';
import type { ReactNode } from 'react';

function categoryChanges(changes: YahooCategoryChange[], categories: YahooCategory[]) {
    return changes
        .map(({ label, categoryId, delta }) => {
            const category = categories.find(({ id }) => id === categoryId);
            // Ratios are fractions in the API. Their differences read as percentage points.
            const change = isPercent(category) ? `${statDelta(delta * 100)} pp` : statDelta(delta);
            return `${label} (${change})`;
        })
        .join(', ');
}

const ADVICE_COVERAGE_COPY = {
    'credited-results': 'Yahoo hasn’t returned all of the category results used by your build.',
    availability: 'The Yahoo free-agent or waiver list was incomplete. Refresh advice to check again.',
    'player-stats': 'Some eligible swaps couldn’t be fully evaluated with the Yahoo player stats returned.'
} as const;

function emptyAdviceMessage(view: YahooAnalysisView, reason: YahooRecommendations['emptyReason']) {
    switch (reason) {
        case 'no-weighted-categories':
            return 'Your saved build gives no weight to this league’s supported scoring categories.';
        case 'no-targets':
            if (view === 'matchup')
                return 'There are no trailing categories with Yahoo scores that your build weights.';
            return 'None of your weighted categories with Yahoo ranks are in the bottom half of the league.';
        case 'no-drops':
            return 'Yahoo data shows no players on your roster eligible to drop and evaluate.';
        case 'no-pickups':
            return 'Yahoo returned no free agents or waiver players to evaluate.';
        case 'no-compatible-pairs':
            return 'None of the available players fit a slot Draft Duck could evaluate for a drop.';
        case 'no-positive-swaps':
            return 'None of the eligible swaps improved your build after accounting for category tradeoffs.';
        default:
            return 'No swap suggestions are available for this view.';
    }
}

/** Advice is an estimate based on the saved build and the selected category view. */
export function SwapAdvice({
    categories,
    view,
    result,
    error,
    loading,
    onRequest
}: {
    categories: YahooCategory[];
    view: YahooAnalysisView;
    result: YahooRecommendations | undefined;
    error: ReactNode;
    loading: boolean;
    onRequest: () => void;
}) {
    const noMatches = result?.recommendations.length === 0 && result.coverage !== 'unavailable';
    const coverageReasons = result?.coverageReasons ?? [];

    return (
        <section aria-labelledby='advice-title' className='my-3 min-w-0 md:panel-surface md:panel-inset md:py-4'>
            <h3 id='advice-title' className='panel-title mb-2'>
                Add/drop advice
            </h3>
            {!error && !loading && (
                <Button type='button' variant='outline' onClick={onRequest}>
                    {result ? 'Refresh advice' : 'Find add/drop options'}
                </Button>
            )}
            {loading && (
                <p className='m-0' role='status'>
                    Checking available players…
                </p>
            )}
            {error}
            {result?.coverage === 'unavailable' && (
                <p role='status'>Yahoo data is insufficient for add/drop advice in this view.</p>
            )}
            {coverageReasons.map((reason) => (
                <p key={reason} className='mt-0 text-sm text-muted-foreground' role='status'>
                    {ADVICE_COVERAGE_COPY[reason]}
                </p>
            ))}
            {result?.coverage === 'partial' && coverageReasons.length === 0 && (
                <p className='mt-0 text-sm text-muted-foreground'>
                    Some swaps couldn’t be fully evaluated with the Yahoo data returned.
                </p>
            )}
            {noMatches && <p role='status'>{emptyAdviceMessage(view, result.emptyReason)}</p>}
            {!!result?.recommendations.length && (
                <>
                    <p className='mt-0 text-sm text-muted-foreground'>
                        Estimated per-game changes for compatible roster slots. Yahoo applies acquisition limits and
                        waiver rules.
                    </p>
                    <ul className='m-0 divide-y divide-border border-y border-border'>
                        {result.recommendations.map(({ pickup, drop, improvements, tradeoffs }) => {
                            const waiverDate = shortDate(pickup.waiverDate);
                            let availability = 'Free agent';
                            if (pickup.availability === 'waiver') {
                                availability = waiverDate ? `Waivers clear ${waiverDate}` : 'On waivers';
                            }

                            return (
                                <li key={`${pickup.playerKey}:${drop.playerKey}`} className='grid list-none gap-1 py-3'>
                                    <p className='m-0'>
                                        <strong>Add {pickup.name}</strong>{' '}
                                        <span className='text-sm text-muted-foreground'>· {availability}</span>
                                    </p>
                                    <p className='m-0'>Drop {drop.name}</p>
                                    <p className='m-0 text-sm'>
                                        <strong>Improves</strong> {categoryChanges(improvements, categories)}
                                    </p>
                                    {tradeoffs.length > 0 && (
                                        <p className='m-0 text-sm text-muted-foreground'>
                                            <strong>Tradeoffs</strong> {categoryChanges(tradeoffs, categories)}
                                        </p>
                                    )}
                                </li>
                            );
                        })}
                    </ul>
                </>
            )}
        </section>
    );
}
