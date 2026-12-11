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
    type DraftProfile,
    type NamedBuildId
} from '@draft-duck/core';
import { useId, useMemo, useState } from 'react';

const SAVE_ERROR = 'Couldn’t save your build. Try again.';
/** Show the saved build while changes are staged independently in the drawer. */
export function RosterBuildSettings({ profile, presetFit }: { profile: DraftProfile; presetFit: RosterPresetFit }) {
    const setProfile = useDraftProfileStore((state) => state.setProfile);
    const [weightsOpen, setWeightsOpen] = useState(false);
    const draft = useMemo(() => profileToQuizDraft(profile), [profile]);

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
        <section aria-labelledby='saved-build-title' className='grid gap-3 py-4 panel-inset border-b border-border'>
            <div className='flex flex-wrap items-center justify-between gap-2'>
                <h3 id='saved-build-title' className='panel-title'>
                    {archetypeLabel(profile.archetypeId) ?? 'Custom build'}
                </h3>
                <div className='flex flex-wrap gap-2'>
                    <WeightsDrawer
                        open={weightsOpen}
                        onOpenChange={setWeightsOpen}
                        value={draft}
                        onApply={saveBuild}
                        trigger={
                            <Button type='button' variant='outline'>
                                Edit weights
                            </Button>
                        }
                    />
                    <ChangeBuildDrawer draft={draft} presetFit={presetFit} onApply={saveBuild} />
                </div>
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
                <Button type='button' variant='outline'>
                    Change build
                </Button>
            </DrawerTrigger>
            <DrawerContent>
                <div className='shrink-0 border-b border-border px-4 py-3'>
                    <DrawerTitle>Change build</DrawerTitle>
                    <DrawerDescription className='m-0'>
                        Choose a preset to replace your current weights.
                    </DrawerDescription>
                </div>
                <div className='min-h-0 flex-1 overflow-y-auto px-4 py-4'>
                    <ul aria-label='Build presets' className='m-0 grid list-none gap-2 p-0'>
                        {builds.map((buildId) => {
                            const titleId = `${id}-${buildId}-title`;
                            const helperId = `${id}-${buildId}-helper`;
                            const score = presetFit.scores.get(buildId);
                            const weightSummaryId = `${id}-${buildId}-weights`;

                            return (
                                <li key={buildId} className='min-w-0'>
                                    <Button
                                        type='button'
                                        variant={selected === buildId ? 'secondary' : 'outline'}
                                        className={namedBuildCardClassName}
                                        aria-pressed={selected === buildId}
                                        aria-labelledby={titleId}
                                        aria-describedby={`${helperId} ${weightSummaryId}`}
                                        onClick={() => setSelected(buildId)}
                                    >
                                        <BuildCardFace
                                            id={buildId}
                                            enabledCats={draft.enabledCats}
                                            titleId={titleId}
                                            helperId={helperId}
                                            weightSummaryId={weightSummaryId}
                                        />
                                    </Button>
                                    {score !== undefined && (
                                        <p className='mt-1 mb-0 px-2 text-sm text-muted-foreground'>
                                            Actual roster fit {score}/100
                                            {presetFit.winners.includes(buildId) && ' · Closest'}
                                        </p>
                                    )}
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
                        <Button type='button' className='flex-1' disabled={!selected} onClick={apply}>
                            Apply
                        </Button>
                    </div>
                </div>
            </DrawerContent>
        </Drawer>
    );
}
