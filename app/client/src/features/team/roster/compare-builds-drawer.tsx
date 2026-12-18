import { BuildCardFace, namedBuildCardClassName } from '@/features/team/roster/build-card-face';
import { rosterPresetProfile, type RosterPresetFit } from '@/features/team/roster/roster-insights';
import { RosterStrategyComparison } from '@/features/team/roster/roster-strategy';
import { Button } from '@/shared/ui/button';
import { Drawer, DrawerClose, DrawerContent, DrawerDescription, DrawerTitle } from '@/shared/ui/drawer';
import { useMediaQuery } from '@/shared/hooks/use-media-query';
import {
    NAMED_BUILDS,
    ordinal,
    type DraftProfile,
    type NamedBuildId,
    type YahooCategory,
    type YahooRosterBuild,
    type YahooRosterOpportunity
} from '@draft-duck/core';
import { ChevronDown } from 'lucide-react';
import { useId, useState, type ReactNode } from 'react';

import { useSaveBuild, chartCategories } from './build-controls';

/** Stage a preset in one drawer opened from whichever Team view is active. */
export function CompareBuildsDrawer({
    profile,
    saved,
    presetFit,
    categories,
    actual,
    opportunities,
    loading,
    partial,
    error,
    open,
    onOpenChange,
    children
}: {
    profile: DraftProfile;
    saved: boolean;
    presetFit: RosterPresetFit;
    categories: YahooCategory[];
    actual?: YahooRosterBuild;
    opportunities?: YahooRosterOpportunity[];
    loading: boolean;
    partial: boolean;
    error?: ReactNode;
    open: boolean;
    onOpenChange: (open: boolean) => void;
    children: ReactNode;
}) {
    const id = useId();
    const isDesktop = useMediaQuery('(min-width: 768px)');
    const reducedMotion = useMediaQuery('(prefers-reduced-motion: reduce)');
    const [selected, setSelected] = useState<NamedBuildId | null>(null);
    const [saveError, setSaveError] = useState('');
    const saveBuild = useSaveBuild();
    const { winners, alternatives, ranked, scores, evidence } = presetFit;
    const featured = [...winners, ...alternatives];
    const remaining = ranked.filter((buildId) => !featured.includes(buildId));
    const staged = selected && ranked.includes(selected) ? rosterPresetProfile(profile, selected) : null;
    const chartCats = chartCategories(categories, profile.enabledCats);
    const canSave = staged !== null && !loading && !error;

    function changeOpen(next: boolean) {
        if (!next) {
            setSelected(null);
            setSaveError('');
        }

        onOpenChange(next);
    }

    function apply() {
        if (!staged || !canSave) return;

        const failure = saveBuild(staged);
        if (failure) {
            setSaveError(failure);
            return;
        }

        changeOpen(false);
    }

    function renderBuilds(builds: NamedBuildId[], label: string) {
        return (
            <ul aria-label={label} className='m-0 grid list-none divide-y divide-border p-0'>
                {builds.map((buildId) => {
                    const titleId = `${id}-${buildId}-title`;
                    const helperId = `${id}-${buildId}-helper`;
                    const weightSummaryId = `${id}-${buildId}-weights`;
                    const detailId = `${id}-${buildId}-detail`;
                    const score = scores.get(buildId);
                    const winner = winners.includes(buildId);
                    const isSaved = saved && profile.archetypeId === buildId;
                    const details = [
                        isSaved && 'Saved build',
                        winner && (winners.length > 1 ? 'Tied for best fit' : 'Best fit'),
                        score !== undefined && `${score}/100 fit`
                    ]
                        .filter(Boolean)
                        .join(', ');
                    const description = [helperId, weightSummaryId, details && detailId].filter(Boolean).join(' ');

                    return (
                        <li key={buildId} className='min-w-0'>
                            <Button
                                type='button'
                                variant={selected === buildId ? 'secondary' : 'ghost'}
                                className={`${namedBuildCardClassName} rounded-none focus-visible:ring-inset`}
                                aria-pressed={selected === buildId}
                                aria-labelledby={titleId}
                                aria-describedby={description}
                                onClick={() => {
                                    setSelected(buildId);
                                    setSaveError('');
                                }}
                            >
                                <BuildCardFace
                                    id={buildId}
                                    enabledCats={profile.enabledCats}
                                    chartCats={chartCats}
                                    titleId={titleId}
                                    helperId={helperId}
                                    weightSummaryId={weightSummaryId}
                                    titleDetail={
                                        details && (
                                            <span
                                                id={detailId}
                                                className='text-sm font-normal text-muted-foreground tabular-nums'
                                            >
                                                {details}
                                            </span>
                                        )
                                    }
                                />
                            </Button>
                            {selected === buildId && staged && (
                                <div className='px-2 pt-1 pb-3'>
                                    <RosterStrategyComparison
                                        categories={categories}
                                        actual={actual}
                                        opportunities={opportunities}
                                        saved={saved ? profile : null}
                                        preset={staged}
                                        presetName={NAMED_BUILDS[buildId].label}
                                        presetLabel='Preview'
                                    />
                                </div>
                            )}
                        </li>
                    );
                })}
            </ul>
        );
    }

    return (
        <Drawer open={open} onOpenChange={changeOpen} direction={isDesktop ? 'right' : 'bottom'} autoFocus>
            {children}
            <DrawerContent disableAnimation={reducedMotion}>
                <div className='shrink-0 border-b border-border px-4 py-3'>
                    <div className='flex items-center justify-between gap-2'>
                        <DrawerTitle>Compare builds</DrawerTitle>
                        <DrawerClose asChild>
                            <Button type='button' variant='ghost'>
                                Close
                            </Button>
                        </DrawerClose>
                    </div>
                    <DrawerDescription className='m-0'>
                        Compare presets for your current roster. Yahoo still scores punted categories.
                    </DrawerDescription>
                </div>
                <div data-vaul-no-drag className='min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-2'>
                    {loading && (
                        <p role='status' className='m-0 py-2'>
                            Comparing presets…
                        </p>
                    )}
                    {error}
                    {!loading && !error && !scores.size && (
                        <p role='status' className='m-0 py-2 text-sm text-muted-foreground'>
                            {ranked.length
                                ? 'Preset scores need a league percentile for every enabled league category.'
                                : 'This build has no supported scoring categories in this league.'}
                        </p>
                    )}
                    {!!featured.length && renderBuilds(featured, 'Best fit and alternatives')}
                    {!!remaining.length && (
                        <details className='group border-t border-border' open={!featured.length || undefined}>
                            <summary className='flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 px-3 font-medium [&::-webkit-details-marker]:hidden'>
                                {featured.length ? 'More presets' : 'All presets'}
                                <ChevronDown aria-hidden='true' className='size-4 group-open:rotate-180' />
                            </summary>
                            {renderBuilds(remaining, 'Other presets')}
                        </details>
                    )}
                    {scores.size > 0 && (
                        <details className='group border-t border-border'>
                            <summary className='flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 px-3 font-medium [&::-webkit-details-marker]:hidden'>
                                How fit is calculated
                                <ChevronDown aria-hidden='true' className='size-4 group-open:rotate-180' />
                            </summary>
                            <p className='mx-3 mt-0 mb-2 text-sm text-muted-foreground'>
                                Fit is the average of your league percentiles, weighted by the preset’s category
                                priorities. Leaving out a weak category can raise the fit score.
                                {partial && ' Ranks use teams with available stats.'}
                            </p>
                            <dl className='m-0 divide-y divide-border px-3 pb-2 text-sm tabular-nums'>
                                {evidence.map(({ label, percentile, comparableTeams }) => (
                                    <div key={label} className='flex justify-between gap-2 py-1.5'>
                                        <dt>{label}</dt>
                                        <dd className='m-0 text-right text-muted-foreground'>
                                            {percentile !== null &&
                                                `${ordinal(Math.round(percentile))} percentile across `}
                                            {comparableTeams} teams
                                        </dd>
                                    </div>
                                ))}
                            </dl>
                        </details>
                    )}
                </div>
                <div className='shrink-0 border-t border-border px-4 pt-4 pb-[max(1rem,env(safe-area-inset-bottom))]'>
                    {saveError && (
                        <p role='alert' className='mt-0 mb-3 text-sm text-destructive'>
                            {saveError}
                        </p>
                    )}
                    <Button type='button' className='w-full' disabled={!canSave} onClick={apply}>
                        Save build
                    </Button>
                </div>
            </DrawerContent>
        </Drawer>
    );
}
