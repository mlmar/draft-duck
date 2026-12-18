import type { WalkChoiceId } from '@draft-duck/core';
import type { OnboardingDraft } from '@/features/onboarding/model/walk';
import { WalkChoiceCards } from '@/features/onboarding/walk-choice';

type WalkStepProps = { value: OnboardingDraft; questionId: string; onWalkAnswer: (side: WalkChoiceId) => void };

import { walkQuestion } from '@draft-duck/core';

export function WalkStep({ value, questionId, onWalkAnswer }: WalkStepProps) {
    const question = walkQuestion(questionId);
    if (!question) {
        return <p className='mb-0 text-muted-foreground'>No questions left for these categories.</p>;
    }

    return (
        <WalkChoiceCards
            left={question.left}
            right={question.right}
            enabledCats={value.enabledCats}
            onPick={(side) => onWalkAnswer(side)}
        />
    );
}
