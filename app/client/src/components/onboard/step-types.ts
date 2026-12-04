import type { QuizDraft } from '@/lib/quiz';
import type { WalkChoiceId } from '@draft-duck/core';

export type QuizStepProps = {
    value: QuizDraft;
    onChange: (next: QuizDraft) => void;
    questionId?: string;
    onWalkAnswer?: (side: WalkChoiceId) => void;
};
