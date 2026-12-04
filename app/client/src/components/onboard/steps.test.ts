import { describe, expect, it } from 'vitest';
import { buildStep } from '@/components/onboard/steps';
import { appendWalkAnswer, DEFAULT_QUIZ_DRAFT, startWalk, undoLastWalkAnswer } from '@/lib/quiz';

describe('buildStep', () => {
    it('lets the custom editor and legacy named build review save directly', () => {
        expect(buildStep('custom', DEFAULT_QUIZ_DRAFT)).toMatchObject({ id: 'stances', index: 0, count: 1 });
        expect(buildStep('named', DEFAULT_QUIZ_DRAFT)).toMatchObject({ id: 'review', index: 0, count: 1 });
    });

    it('shows only category questions and an editable review, with Back returning to the final question', () => {
        const walk = startWalk(DEFAULT_QUIZ_DRAFT, 7);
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
