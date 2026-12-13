import { BuildCardFace, namedBuildCardClassName } from '@/components/onboard/build-card-face';
import { WeightChart } from '@/components/onboard/weight-chart';
import { WeightsDrawer } from '@/components/onboard/weights-drawer';
import type { RosterPresetFit } from '@/components/team/roster-insights';
import { Button } from '@/components/ui/button';
import {
    Drawer,
    DrawerClose,
    DrawerContent,
    DrawerDescription,
    DrawerTitle,
    DrawerTrigger
} from '@/components/ui/drawer';
import { useMediaQuery } from '@/hooks/use-media-query';
import { applyArchetype, profileToQuizDraft, quizDraftToProfile, type QuizDraft } from '@/lib/quiz';
import { useDraftProfileStore } from '@/stores/draft-profile';
import { archetypeLabel, draftProfileSchema, ordinal, type DraftProfile, type NamedBuildId } from '@draft-duck/core';
import { ChevronDown } from 'lucide-react';
import { useId, useState, type ReactNode } from 'react';

const SAVE_ERROR = 'Couldn’t save your build. Try again.';

function useSaveBuild() {
    const setProfile = useDraftProfileStore((state) => state.setProfile);

    return (next: QuizDraft) => {
        const parsed = draftProfileSchema.safeParse(quizDraftToProfile(next));
        if (!parsed.success) return SAVE_ERROR;

        try {
            setProfile(parsed.data);
        } catch {
            return SAVE_ERROR;
        }
    };
}

export function CompareBuildsButton({
    alternatives = 0,
    variant = 'outline'
}: {
    alternatives?: number;
    variant?: 'outline' | 'default';
}) {
    return (
        <div className='flex flex-wrap items-center gap-x-3 gap-y-1'>
            <DrawerTrigger asChild>
                <Button type='button' variant={variant}>
                    Compare builds
                </Button>
            </DrawerTrigger>
            {alternatives > 0 && (
                <span className='text-sm text-muted-foreground'>
                    {alternatives} {alternatives === 1 ? 'alternative' : 'alternatives'}
                </span>
            )}
        </div>
    );
}

/** Keep the manager's saved strategy and the roster recommendation visible together. */
export function RosterBuildSettings({
    profile,
    savedFit,
    presetFit,
    rationale,
    loading,
    partial
}: {
    profile: DraftProfile | null;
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
            <section
                aria-labelledby='saved-build-title'
                className='flex min-w-0 flex-wrap items-center justify-between gap-3 px-4 py-3 md:items-start'
            >
                <div className='min-w-0'>
                    <h2 id='saved-build-title' className='m-0 text-sm font-semibold text-muted-foreground'>
                        Your saved build
                    </h2>
                    <p className='panel-title mt-1'>
                        {profile ? (archetypeLabel(profile.archetypeId) ?? 'Custom build') : 'No saved build'}
                    </p>
                    {profile && savedFit && <p className='m-0 mt-1 text-sm text-muted-foreground'>{savedFit}</p>}
                </div>
                {profile && (
                    <WeightsDrawer
                        open={weightsOpen}
                        onOpenChange={setWeightsOpen}
                        value={profileToQuizDraft(profile)}
                        onApply={saveBuild}
                        trigger={
                            <Button type='button' variant='outline'>
                                Edit weights
                            </Button>
                        }
                    />
                )}
            </section>
            <section aria-labelledby='top-preset-title' className='flex min-w-0 flex-col items-start gap-2 px-4 py-3'>
                <h2 id='top-preset-title' className='m-0 text-sm font-semibold text-muted-foreground'>
                    Top preset for your roster
                </h2>
                {top ? (
                    <>
                        <div className='flex flex-wrap items-baseline gap-x-2'>
                            <p className='panel-title'>{winners.map((id) => archetypeLabel(id)).join(', ')}</p>
                            <span className='text-sm text-muted-foreground tabular-nums'>
                                {scores.get(top)}/100 fit{winners.length > 1 && ' · Tied'}
                            </span>
                        </div>
                        {rationale && <p className='m-0 text-sm text-muted-foreground'>{rationale}</p>}
                        {partial && (
                            <p className='m-0 text-sm text-muted-foreground'>Ranks use teams with available stats.</p>
                        )}
                    </>
                ) : (
                    <p role='status' className='m-0 text-sm text-muted-foreground'>
                        {loading ? 'Comparing presets…' : 'Preset fit unavailable.'}
                    </p>
                )}
                <div className='mt-auto'>
                    <CompareBuildsButton alternatives={alternatives.length} variant='default' />
                </div>
            </section>
        </div>
    );
}

export function RosterBuildWeights({ profile, saved }: { profile: DraftProfile; saved: boolean }) {
    const { enabledCats, stances, intensity } = profileToQuizDraft(profile);

    return (
        <div role='group' aria-labelledby='build-weights-label' className='min-w-0 border-b border-border pb-2'>
            <p id='build-weights-label' className='m-0 text-sm font-medium text-muted-foreground'>
                {saved ? 'Build weights' : 'Neutral preview'}
            </p>
            <WeightChart enabledCats={enabledCats} stances={stances} tuners={intensity} variant='mini' compact />
        </div>
    );
}

/** Stage a preset in one drawer opened from whichever Team view is active. */
export function CompareBuildsDrawer({
    profile,
    saved,
    presetFit,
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
    const canSave = selected !== null && ranked.includes(selected) && !loading && !error;

    function changeOpen(next: boolean) {
        if (!next) {
            setSelected(null);
            setSaveError('');
        }

        onOpenChange(next);
    }

    function apply() {
        if (!selected || !canSave) return;

        const failure = saveBuild(applyArchetype(profileToQuizDraft(profile), selected));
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
                        winner && (winners.length > 1 ? 'Tied for top' : 'Top preset'),
                        score !== undefined && `${score}/100 fit`
                    ]
                        .filter(Boolean)
                        .join(' · ');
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
                    {!!featured.length && renderBuilds(featured, 'Top presets and alternatives')}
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
                                priorities.
                                {partial && ' Ranks use teams with available stats.'}
                            </p>
                            <dl className='m-0 divide-y divide-border px-3 pb-2 text-sm tabular-nums'>
                                {evidence.map(({ label, percentile, comparableTeams }) => (
                                    <div key={label} className='flex justify-between gap-2 py-1.5'>
                                        <dt>{label}</dt>
                                        <dd className='m-0 text-right text-muted-foreground'>
                                            {percentile !== null && `${ordinal(Math.round(percentile))} percentile · `}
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
