import {
    startWalk,
    appendWalkAnswer,
    undoLastWalkAnswer,
    newWalkSeed,
    type OnboardingDraft,
    type OnboardPath
} from '@/features/onboarding/model/walk';
import { QuizShell } from '@/features/onboarding/quiz-shell';
import { buildStep } from '@/features/onboarding/steps';
import { StancesStep } from '@/features/onboarding/steps/stances-step';
import { WalkStep } from '@/features/onboarding/steps/walk-step';
import { WeightChartPanel } from '@/build/editor/weight-chart';
import {
    applyArchetype,
    DEFAULT_BUILD_DRAFT,
    namedBuildDraft,
    profileToBuildDraft,
    buildDraftToProfile
} from '@/build/model/build-draft';
import { useDraftProfileStore } from '@/build/persistence/draft-profile';
import { archetypeLabel, previewFromAnswers, tunersForStances, type WalkChoiceId } from '@draft-duck/core';
import { useNavigate, useSearch } from '@tanstack/react-router';
import { useEffect, useState } from 'react';

/** Restore a starting build and guide any quiz questions before handing the saved profile to Team. */
export function OnboardQuiz() {
    const search = useSearch({ from: '/onboard' });
    const navigate = useNavigate({ from: '/onboard' });
    const setProfile = useDraftProfileStore((state) => state.setProfile);
    const [entry, setEntry] = useState<{ path: OnboardPath; draft: OnboardingDraft } | null>(null);
    const [saveError, setSaveError] = useState<string | null>(null);

    useEffect(() => {
        // Snapshot the saved build on entry so further edits stay local until the manager saves.
        useDraftProfileStore.getState().hydrate();
        const profile = useDraftProfileStore.getState().profile;
        const restored = profile ? profileToBuildDraft(profile) : DEFAULT_BUILD_DRAFT;

        if (search.start === 'not-sure') {
            const walk = startWalk(restored, newWalkSeed());
            const draft = walk.walkQuestionIds?.length ? walk : applyArchetype(walk, 'balanced');
            setEntry({ path: 'not-sure', draft });
        } else if (search.build === 'custom') {
            setEntry({ path: 'custom', draft: applyArchetype(restored, 'custom') });
        } else if (search.build) {
            setEntry({ path: 'named', draft: namedBuildDraft(search.build, profile) });
        } else if (profile) {
            setEntry({ path: restored.archetypeId === 'custom' ? 'custom' : 'named', draft: restored });
        } else {
            void navigate({ to: '/', replace: true });
        }
    }, [navigate, search.build, search.start]);

    if (!entry) return <p role='status'>Loading build setup…</p>;

    const { path, draft } = entry;
    const step = buildStep(path, draft);
    const answers = draft.walkAnswers ?? [];

    function updateDraft(next: OnboardingDraft) {
        setSaveError(null);
        setEntry({ path, draft: next });
    }

    function finishQuiz() {
        setSaveError(null);
        const failure = setProfile(buildDraftToProfile(draft));
        if (failure === 'invalid') {
            setSaveError('Choose at least one category before saving your build.');
            return;
        }

        if (failure === 'storage') {
            setSaveError('Couldn’t save your build. Check that browser storage is enabled and try again.');
            return;
        }

        void navigate({ to: '/team' });
    }

    function handleBack() {
        if (answers.length > 0) {
            updateDraft(undoLastWalkAnswer(draft));
            return;
        }

        void navigate({ to: '/', replace: true });
    }

    const tuners =
        step.id === 'walk'
            ? previewFromAnswers(draft.walkQuestionIds ?? [], answers, draft.enabledCats)
            : tunersForStances(draft.stances, draft.enabledCats, draft.intensity);
    const buildName = archetypeLabel(draft.archetypeId ?? undefined) ?? 'Custom build';
    const chart = (
        <WeightChartPanel
            draft={{ ...draft, intensity: tuners }}
            tuners={tuners}
            editable={step.id !== 'walk'}
            onChange={updateDraft}
        />
    );

    return (
        <QuizShell
            title={step.id === 'review' ? buildName : step.title}
            description={
                step.id === 'stances' ? 'Punting is optional. Choose the categories you want to prioritize.' : undefined
            }
            questionProgress={step.id === 'walk' ? { index: step.index, count: step.count - 1 } : undefined}
            onBack={handleBack}
            onContinue={step.id === 'walk' ? undefined : finishQuiz}
            continueLabel='Save build and open Team'
        >
            {step.id !== 'walk' && saveError && (
                <p role='alert' className='mt-4 mb-0 text-destructive'>
                    {saveError}
                </p>
            )}
            {step.id === 'walk' && (
                <div className='mt-4 grid gap-6 lg:grid-cols-2 lg:items-start'>
                    <WalkStep
                        value={draft}
                        questionId={step.questionId}
                        onWalkAnswer={(side: WalkChoiceId) => updateDraft(appendWalkAnswer(draft, side, step.index))}
                    />
                    {answers.length > 0 && chart}
                </div>
            )}
            {step.id === 'stances' && (
                <div className='mt-6 grid gap-6 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)] lg:items-start lg:gap-8'>
                    <StancesStep value={draft} onChange={updateDraft} />
                    {chart}
                </div>
            )}
            {step.id === 'review' && <div className='mt-4 max-w-2xl'>{chart}</div>}
        </QuizShell>
    );
}
