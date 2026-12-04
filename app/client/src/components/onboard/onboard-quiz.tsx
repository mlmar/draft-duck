import { QuizShell } from '@/components/onboard/quiz-shell';
import { buildStep } from '@/components/onboard/steps';
import { StancesStep } from '@/components/onboard/steps/stances-step';
import { WalkStep } from '@/components/onboard/steps/walk-step';
import { WeightChartPanel } from '@/components/onboard/weight-chart';
import {
    applyArchetype,
    appendWalkAnswer,
    DEFAULT_QUIZ_DRAFT,
    namedBuildDraft,
    newWalkSeed,
    profileToQuizDraft,
    quizDraftToProfile,
    startWalk,
    undoLastWalkAnswer,
    type OnboardPath,
    type QuizDraft
} from '@/lib/quiz';
import { useDraftProfileStore } from '@/stores/draft-profile';
import {
    ARCHETYPE_LABELS,
    draftProfileSchema,
    isNamedBuildId,
    previewFromAnswers,
    tunersForStances,
    type WalkChoiceId
} from '@draft-duck/core';
import { useNavigate, useSearch } from '@tanstack/react-router';
import { useEffect, useState } from 'react';

export function OnboardQuiz() {
    const search = useSearch({ from: '/onboard' });
    const navigate = useNavigate({ from: '/onboard' });
    const setProfile = useDraftProfileStore((state) => state.setProfile);
    const [entry, setEntry] = useState<{ path: OnboardPath; draft: QuizDraft } | null>(null);
    const [saveError, setSaveError] = useState<string | null>(null);

    useEffect(() => {
        function applySaved() {
            const profile = useDraftProfileStore.getState().profile;
            const restored = profile ? profileToQuizDraft(profile) : DEFAULT_QUIZ_DRAFT;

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
        }

        const unsubscribe = useDraftProfileStore.persist.onFinishHydration(applySaved);
        if (useDraftProfileStore.persist.hasHydrated()) applySaved();
        return unsubscribe;
    }, [navigate, search.build, search.start]);

    if (!entry) return <p role='status'>Loading build setup…</p>;

    const { path, draft } = entry;
    const step = buildStep(path, draft);
    const answers = draft.walkAnswers ?? [];

    function updateDraft(next: QuizDraft) {
        setSaveError(null);
        setEntry({ path, draft: next });
    }

    function finishQuiz() {
        const parsed = draftProfileSchema.safeParse(quizDraftToProfile(draft));
        if (!parsed.success) {
            setSaveError('Choose at least one category before saving your build.');
            return;
        }

        try {
            setProfile(parsed.data);
        } catch {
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
    const snapCaption =
        draft.snappedFromWalk && draft.archetypeId && isNamedBuildId(draft.archetypeId)
            ? `Closest build: ${ARCHETYPE_LABELS[draft.archetypeId]}`
            : null;
    const chart = (
        <WeightChartPanel
            draft={{ ...draft, intensity: tuners }}
            tuners={tuners}
            editable={step.id !== 'walk'}
            caption={snapCaption}
            onChange={updateDraft}
        />
    );

    return (
        <QuizShell
            title={step.title}
            description={
                step.id === 'stances' ? 'Punting is optional. Choose the categories you want to prioritize.' : undefined
            }
            stepIndex={step.index}
            stepCount={step.count}
            onBack={handleBack}
            onContinue={step.id === 'walk' ? undefined : finishQuiz}
            continueLabel='Save build'
        >
            {saveError && (
                <p role='alert' className='mt-4 mb-0 text-destructive'>
                    {saveError}
                </p>
            )}
            {step.id === 'walk' && (
                <div className='mt-6 grid gap-6'>
                    {chart}
                    <WalkStep
                        value={draft}
                        onChange={updateDraft}
                        questionId={step.questionId}
                        onWalkAnswer={(side: WalkChoiceId) => updateDraft(appendWalkAnswer(draft, side, step.index))}
                    />
                </div>
            )}
            {step.id === 'stances' && (
                <div className='mt-6 grid gap-6 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)] lg:items-start lg:gap-8'>
                    <StancesStep value={draft} onChange={updateDraft} />
                    {chart}
                </div>
            )}
            {step.id === 'review' && <div className='mt-6 max-w-2xl'>{chart}</div>}
        </QuizShell>
    );
}
