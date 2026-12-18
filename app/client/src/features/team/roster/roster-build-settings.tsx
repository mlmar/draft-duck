import { WeightChart } from '@/build/editor/weight-chart';
import { WeightsDrawer } from '@/build/editor/weights-drawer';
import { type RosterPresetFit } from '@/features/team/roster/roster-insights';
import { Button } from '@/shared/ui/button';
import { profileToBuildDraft, buildDraftToProfile } from '@/build/model/build-draft';
import { archetypeLabel, type DraftProfile, type YahooCategory } from '@draft-duck/core';
import { useState } from 'react';

import { CompareBuildsButton, useSaveBuild, chartCategories } from './build-controls';

/** Keep the manager's saved strategy and the roster recommendation visible together. */
export function RosterBuildSettings({
    profile,
    hasSavedBuild,
    categories,
    savedFit,
    presetFit,
    rationale,
    loading,
    partial
}: {
    profile: DraftProfile;
    hasSavedBuild: boolean;
    categories: YahooCategory[];
    savedFit?: string;
    presetFit: RosterPresetFit;
    rationale?: string;
    loading: boolean;
    partial: boolean;
}) {
    const saveBuild = useSaveBuild();
    const [weightsOpen, setWeightsOpen] = useState(false);
    const { winners, scores, alternatives } = presetFit;
    const top = winners[0];

    return (
        <div className='panel-surface grid min-w-0 divide-y divide-border md:grid-cols-2 md:divide-x md:divide-y-0'>
            <section aria-labelledby='saved-build-title' className='grid min-w-0 content-start gap-2 px-4 py-3'>
                <div className='flex min-w-0 flex-wrap items-start justify-between gap-3'>
                    <div className='min-w-0'>
                        <h2 id='saved-build-title' className='m-0 text-sm font-semibold text-muted-foreground'>
                            Your Build
                        </h2>
                        <p className='panel-title mt-1'>
                            {hasSavedBuild
                                ? (archetypeLabel(profile.archetypeId) ?? 'Custom build')
                                : 'No build selected'}
                        </p>
                        {hasSavedBuild && savedFit && (
                            <p className='m-0 mt-1 text-sm text-muted-foreground'>{savedFit}</p>
                        )}
                    </div>
                    {hasSavedBuild && (
                        <WeightsDrawer
                            open={weightsOpen}
                            onOpenChange={setWeightsOpen}
                            value={profileToBuildDraft(profile)}
                            onApply={(draft) => saveBuild(buildDraftToProfile(draft))}
                            trigger={
                                <Button type='button' variant='outline'>
                                    Edit weights
                                </Button>
                            }
                        />
                    )}
                </div>
                <RosterBuildWeights profile={profile} saved={hasSavedBuild} categories={categories} />
            </section>
            <section aria-labelledby='top-preset-title' className='flex min-w-0 flex-col items-start gap-2 px-4 py-3'>
                <h2 id='top-preset-title' className='m-0 text-sm font-semibold text-muted-foreground'>
                    Best fit for your roster
                </h2>
                {top ? (
                    <>
                        <div className='flex flex-wrap items-baseline gap-x-2'>
                            <p className='panel-title'>{winners.map((id) => archetypeLabel(id)).join(', ')}</p>
                            <span className='text-sm text-muted-foreground tabular-nums'>
                                {scores.get(top)}/100 fit{winners.length > 1 && ' (tie)'}
                            </span>
                        </div>
                        {rationale && <p className='m-0 text-sm text-muted-foreground'>{rationale}</p>}
                        {partial && (
                            <p className='m-0 text-sm text-muted-foreground'>Ranks use teams with available stats.</p>
                        )}
                    </>
                ) : (
                    <p role='status' className='m-0 text-sm text-muted-foreground'>
                        {loading ? 'Comparing presets…' : 'Best fit unavailable.'}
                    </p>
                )}
                <div className='mt-auto flex flex-wrap items-center gap-x-3 gap-y-1'>
                    <CompareBuildsButton />
                    {alternatives.length > 0 && (
                        <span className='text-sm text-muted-foreground'>
                            {alternatives.length} {alternatives.length === 1 ? 'alternative' : 'alternatives'}
                        </span>
                    )}
                </div>
            </section>
        </div>
    );
}

function RosterBuildWeights({
    profile,
    saved,
    categories
}: {
    profile: DraftProfile;
    saved: boolean;
    categories: YahooCategory[];
}) {
    const { enabledCats, stances, intensity } = profileToBuildDraft(profile);
    const cats = chartCategories(categories, enabledCats);
    if (!cats.length) return null;

    return (
        <div role='group' aria-labelledby='build-weights-label' className='w-full min-w-0'>
            <p id='build-weights-label' className='m-0 text-sm font-medium text-muted-foreground'>
                {saved ? 'Build weights' : 'Neutral preview'}
            </p>
            <WeightChart enabledCats={cats} stances={stances} tuners={intensity} variant='mini' compact />
        </div>
    );
}
