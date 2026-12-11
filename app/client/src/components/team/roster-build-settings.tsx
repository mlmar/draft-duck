import { BuildCardFace, namedBuildCardClassName } from '@/components/onboard/build-card-face';
import { WeightChart } from '@/components/onboard/weight-chart';
import { WeightsDrawer } from '@/components/onboard/weights-drawer';
import type { RosterPresetFit } from '@/components/team/roster-insights';
import { Button } from '@/components/ui/button';
import { Drawer, DrawerContent, DrawerDescription, DrawerTitle, DrawerTrigger } from '@/components/ui/drawer';
import { useMediaQuery } from '@/hooks/use-media-query';
import { applyArchetype, profileToQuizDraft, quizDraftToProfile, type QuizDraft } from '@/lib/quiz';
import { useDraftProfileStore } from '@/stores/draft-profile';
import {
    archetypeLabel,
    draftProfileSchema,
    isNamedBuildVisible,
    NAMED_BUILD_IDS,
    ordinal,
    type DraftProfile,
    type NamedBuildId
} from '@draft-duck/core';
import { ChevronDown } from 'lucide-react';
import { useId, useMemo, useState } from 'react';

const SAVE_ERROR = 'Couldn’t save your build. Try again.';
const buildAction = 'px-2 font-medium text-primary hover:text-primary';

/** Show the saved build while changes are staged independently in the drawer. */
export function RosterBuildSettings({
    profile,
    presetFit,
    loading
}: {
    profile: DraftProfile;
    presetFit: RosterPresetFit;
    loading: boolean;
}) {
    const setProfile = useDraftProfileStore((state) => state.setProfile);
    const [weightsOpen, setWeightsOpen] = useState(false);
    const draft = useMemo(() => profileToQuizDraft(profile), [profile]);
    const { winners, scores } = presetFit;
    const best = winners[0];
    const presetStatus = loading ? 'Comparing presets…' : 'Preset fit unavailable';

    function saveBuild(next: QuizDraft) {
        const parsed = draftProfileSchema.safeParse(quizDraftToProfile(next));
        if (!parsed.success) return SAVE_ERROR;

        try {
            setProfile(parsed.data);
        } catch {
            return SAVE_ERROR;
        }
    }

    return (
        <section aria-labelledby='saved-build-title' className='grid gap-2 border-b border-border pt-2'>
            <div className='flex flex-wrap items-center justify-between gap-x-2'>
                <h3 id='saved-build-title' className='panel-title'>
                    {archetypeLabel(profile.archetypeId) ?? 'Custom build'}
                </h3>
                <WeightsDrawer
                    open={weightsOpen}
                    onOpenChange={setWeightsOpen}
                    value={draft}
                    onApply={saveBuild}
                    applyButtonClassName='rounded-full'
                    trigger={
                        <Button type='button' variant='ghost' className={buildAction}>
                            Edit weights
                        </Button>
                    }
                />
            </div>
            <div role='group' aria-labelledby='build-weights-label' className='min-w-0'>
                <p id='build-weights-label' className='m-0 text-sm font-medium text-muted-foreground'>
                    Build weights
                </p>
                <WeightChart
                    enabledCats={draft.enabledCats}
                    stances={draft.stances}
                    tuners={draft.intensity}
                    variant='mini'
                    compact
                />
            </div>
            <div className='flex flex-wrap items-center justify-between gap-x-2 border-t border-border py-2'>
                <div className='min-w-0'>
                    <h4 className='m-0 text-sm font-medium text-muted-foreground'>
                        {winners.length > 1 ? 'Closest presets (tie)' : 'Closest preset'}
                    </h4>
                    {best ? (
                        <p className='m-0 flex flex-wrap items-baseline gap-x-2'>
                            <strong>{winners.map((id) => archetypeLabel(id)).join(', ')}</strong>
                            <span className='text-sm text-muted-foreground tabular-nums'>
                                {scores.get(best)}/100 fit
                            </span>
                        </p>
                    ) : (
                        <p className='m-0 text-sm'>{presetStatus}</p>
                    )}
                </div>
                <ChangeBuildDrawer draft={draft} presetFit={presetFit} onApply={saveBuild} />
            </div>
        </section>
    );
}

/** Preview presets for the saved categories and apply a choice only after confirmation. */
function ChangeBuildDrawer({
    draft,
    onApply,
    presetFit
}: {
    draft: QuizDraft;
    onApply: (next: QuizDraft) => void | string;
    presetFit: RosterPresetFit;
}) {
    const id = useId();
    const isDesktop = useMediaQuery('(min-width: 768px)');
    const [open, setOpen] = useState(false);
    const [selected, setSelected] = useState<NamedBuildId | null>(null);
    const [error, setError] = useState('');
    const builds = NAMED_BUILD_IDS.filter((buildId) => isNamedBuildVisible(buildId, draft.enabledCats));

    function changeOpen(next: boolean) {
        if (!next) {
            setSelected(null);
            setError('');
        }

        setOpen(next);
    }

    function apply() {
        if (!selected) return;

        // Rebuild priorities using the saved league categories and draft settings.
        const saveError = onApply(applyArchetype(draft, selected));
        if (saveError) {
            setError(saveError);
            return;
        }

        changeOpen(false);
    }

    return (
        <Drawer open={open} onOpenChange={changeOpen} direction={isDesktop ? 'right' : 'bottom'} autoFocus>
            <DrawerTrigger asChild>
                <Button type='button' variant='ghost' className={buildAction}>
                    Change build
                </Button>
            </DrawerTrigger>
            <DrawerContent>
                <div className='shrink-0 border-b border-border px-4 py-3'>
                    <DrawerTitle>Change build</DrawerTitle>
                    <DrawerDescription className='m-0'>
                        Compare preset weights and fit on your actual roster.
                    </DrawerDescription>
                </div>
                <div data-vaul-no-drag className='min-h-0 flex-1 overflow-y-auto px-4 py-2'>
                    {presetFit.scores.size > 0 ? (
                        <details className='group border-b border-border'>
                            <summary className='flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 px-3 font-medium [&::-webkit-details-marker]:hidden'>
                                Roster fit evidence
                                <ChevronDown aria-hidden='true' className='size-4 group-open:rotate-180' />
                            </summary>
                            <dl className='m-0 divide-y divide-border px-3 pb-2 text-sm tabular-nums'>
                                {presetFit.evidence.map(({ label, percentile, comparableTeams }) => (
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
                    ) : (
                        <p className='m-0 border-b border-border px-3 py-2 text-sm text-muted-foreground'>
                            Preset scores need a league percentile for every enabled league category.
                        </p>
                    )}
                    <ul aria-label='Build presets' className='m-0 grid list-none divide-y divide-border p-0'>
                        {builds.map((buildId) => {
                            const titleId = `${id}-${buildId}-title`;
                            const helperId = `${id}-${buildId}-helper`;
                            const score = presetFit.scores.get(buildId);
                            const weightSummaryId = `${id}-${buildId}-weights`;
                            const scoreId = `${id}-${buildId}-fit`;
                            const description = [helperId, weightSummaryId, score !== undefined && scoreId]
                                .filter(Boolean)
                                .join(' ');

                            return (
                                <li key={buildId} className='min-w-0'>
                                    <Button
                                        type='button'
                                        variant={selected === buildId ? 'secondary' : 'ghost'}
                                        className={`${namedBuildCardClassName} rounded-none focus-visible:ring-inset`}
                                        aria-pressed={selected === buildId}
                                        aria-labelledby={titleId}
                                        aria-describedby={description}
                                        onClick={() => setSelected(buildId)}
                                    >
                                        <BuildCardFace
                                            id={buildId}
                                            enabledCats={draft.enabledCats}
                                            titleId={titleId}
                                            helperId={helperId}
                                            weightSummaryId={weightSummaryId}
                                            titleDetail={
                                                score !== undefined && (
                                                    <span
                                                        id={scoreId}
                                                        className='text-sm font-normal text-muted-foreground tabular-nums'
                                                    >
                                                        {presetFit.winners.includes(buildId) && 'Closest · '}
                                                        {score}/100 fit
                                                    </span>
                                                )
                                            }
                                        />
                                    </Button>
                                </li>
                            );
                        })}
                    </ul>
                </div>
                <div className='shrink-0 border-t border-border px-4 pt-4 pb-[max(1rem,env(safe-area-inset-bottom))]'>
                    {error && (
                        <p role='alert' className='mt-0 mb-3 text-sm text-destructive'>
                            {error}
                        </p>
                    )}
                    <div className='flex gap-3'>
                        <Button type='button' variant='outline' className='flex-1' onClick={() => changeOpen(false)}>
                            Cancel
                        </Button>
                        <Button type='button' className='flex-1 rounded-full' disabled={!selected} onClick={apply}>
                            Apply
                        </Button>
                    </div>
                </div>
            </DrawerContent>
        </Drawer>
    );
}
