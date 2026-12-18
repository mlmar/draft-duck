import { buildFromWalkAnswers, pickWalkQuestions, type WalkChoiceId } from '@draft-duck/core';

import { applyArchetype, type BuildDraft } from '@/build/model/build-draft';

export type OnboardPath = 'named' | 'custom' | 'not-sure';
export type OnboardingDraft = BuildDraft & {
    walkSeed?: number;
    walkQuestionIds?: string[];
    walkAnswers?: WalkChoiceId[];
    snappedFromWalk?: boolean;
};

export function startWalk(draft: OnboardingDraft, seed: number): OnboardingDraft {
    const walkQuestionIds = pickWalkQuestions(draft.enabledCats, seed);
    return {
        ...draft,
        walkSeed: seed,
        walkQuestionIds,
        walkAnswers: [],
        snappedFromWalk: false,
        archetypeId: null,
        stances: {},
        intensity: {}
    };
}

// q must match the current answer count. A stale tap or a mismatched ?q= must not append.
export function appendWalkAnswer(draft: OnboardingDraft, side: WalkChoiceId, q: number): OnboardingDraft {
    const ids = draft.walkQuestionIds ?? [];
    const answers = draft.walkAnswers ?? [];
    if (answers.length !== q || q < 0 || q >= ids.length) return draft;

    const nextAnswers = [...answers, side];
    if (nextAnswers.length < ids.length) {
        return { ...draft, walkAnswers: nextAnswers, snappedFromWalk: false };
    }

    const nearest = buildFromWalkAnswers(ids, nextAnswers, draft.enabledCats);
    return {
        ...applyArchetype(draft, nearest),
        walkSeed: draft.walkSeed,
        walkQuestionIds: ids,
        walkAnswers: nextAnswers,
        snappedFromWalk: true
    };
}

// Pop one answer and clear the snapped build when returning from review.
export function undoLastWalkAnswer(draft: OnboardingDraft): OnboardingDraft {
    const answers = (draft.walkAnswers ?? []).slice(0, -1);
    return {
        ...draft,
        walkAnswers: answers,
        snappedFromWalk: false,
        archetypeId: null,
        stances: {},
        intensity: {}
    };
}

export function newWalkSeed(): number {
    return Math.floor(Math.random() * 0xffffffff);
}
