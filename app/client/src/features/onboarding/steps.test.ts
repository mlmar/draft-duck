import { describe, expect, it } from 'vitest';
import { buildStep } from '@/features/onboarding/steps';
import { DEFAULT_BUILD_DRAFT } from '@/build/model/build-draft';
import { appendWalkAnswer, startWalk, undoLastWalkAnswer } from './model/walk';

describe('buildStep', () => {
    it('lets the custom editor and legacy named build review save directly', () => {
        expect(buildStep('custom', DEFAULT_BUILD_DRAFT)).toMatchObject({ id: 'stances', index: 0, count: 1 });
        expect(buildStep('named', DEFAULT_BUILD_DRAFT)).toMatchObject({ id: 'review', index: 0, count: 1 });
    });

    it('shows only category questions and an editable review, with Back returning to the final question', () => {
        const walk = startWalk(DEFAULT_BUILD_DRAFT, 7);
        const questions = walk.walkQuestionIds ?? [];
        expect(questions.length).toBeGreaterThan(0);
        expect(buildStep('not-sure', walk)).toMatchObject({ id: 'walk', index: 0, questionId: questions[0] });

        const complete = questions.reduce((draft, _, index) => appendWalkAnswer(draft, 'left', index), walk);
        expect(buildStep('not-sure', complete)).toMatchObject({
            id: 'review',
            index: questions.length,
            count: questions.length + 1
        });

        const reopened = undoLastWalkAnswer(complete);
        expect(buildStep('not-sure', reopened)).toMatchObject({
            id: 'walk',
            index: questions.length - 1,
            questionId: questions.at(-1)
        });
    });
});
