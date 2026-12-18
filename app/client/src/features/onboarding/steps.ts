import { type OnboardingDraft, type OnboardPath } from '@/features/onboarding/model/walk';
import { walkQuestion } from '@draft-duck/core';

export function buildStep(path: OnboardPath, draft: OnboardingDraft) {
    const questions = draft.walkQuestionIds ?? [];
    const answered = draft.walkAnswers?.length ?? 0;
    const questionId = questions[answered];
    const count = questions.length + 1;

    if (path === 'not-sure' && questionId && !draft.snappedFromWalk) {
        return {
            id: 'walk',
            title: walkQuestion(questionId)?.prompt ?? 'Find your build',
            index: answered,
            count,
            questionId
        } as const;
    }

    if (path === 'custom') {
        return { id: 'stances', title: 'Pick your punt', index: 0, count: 1 } as const;
    }

    return { id: 'review', title: 'Review your build', index: count - 1, count } as const;
}
