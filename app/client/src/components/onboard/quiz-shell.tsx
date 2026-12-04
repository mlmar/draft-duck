import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { ArrowLeft, ArrowRight } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';

type QuizShellProps = {
    title: string;
    description?: string;
    questionProgress?: { index: number; count: number };
    onBack: () => void;
    onContinue?: () => void;
    continueLabel?: string;
    continuing?: boolean;
    children: ReactNode;
};

export function QuizShell({
    title,
    description,
    questionProgress,
    onBack,
    onContinue,
    continueLabel = 'Continue',
    continuing = false,
    children
}: QuizShellProps) {
    const heading = useRef<HTMLHeadingElement>(null);
    const questionIndex = questionProgress?.index ?? null;
    const previousStep = useRef({ title, questionIndex });
    const [animateFill, setAnimateFill] = useState(false);

    useEffect(() => {
        setAnimateFill(true);
    }, []);

    useEffect(() => {
        if (previousStep.current.title !== title || previousStep.current.questionIndex !== questionIndex) {
            heading.current?.focus();
        }
        previousStep.current = { title, questionIndex };
    }, [title, questionIndex]);

    const questionNumber = questionProgress ? questionProgress.index + 1 : 0;
    const questionCount = questionProgress?.count ?? 0;
    const questionLabel = `Question ${questionNumber} of ${questionCount}`;

    return (
        <div>
            <header className='grid gap-2'>
                <div className='flex items-center justify-between gap-3'>
                    <Button type='button' variant='ghost' onClick={onBack} className='-ml-2 px-2'>
                        <ArrowLeft aria-hidden='true' /> Back
                    </Button>
                    {questionProgress && <span className='text-sm text-muted-foreground'>{questionLabel}</span>}
                </div>
                {questionProgress && (
                    <div
                        role='progressbar'
                        aria-valuenow={questionNumber}
                        aria-valuemin={1}
                        aria-valuemax={questionCount}
                        aria-label={questionLabel}
                        className='h-1 w-full overflow-hidden rounded-lg bg-border'
                    >
                        <div
                            className={cn(
                                'h-full w-full origin-left rounded-lg bg-primary',
                                animateFill &&
                                    'transition-transform duration-300 ease-out motion-reduce:transition-none'
                            )}
                            style={{ transform: `scaleX(${questionNumber / questionCount})` }}
                        />
                    </div>
                )}
                <h1 ref={heading} tabIndex={-1} className='mt-2 mb-0 text-2xl font-semibold tracking-tight md:text-3xl'>
                    {title}
                </h1>
                {description && <p className='mb-0 text-muted-foreground'>{description}</p>}
            </header>

            <div className={cn(onContinue && 'pb-24')}>{children}</div>

            {onContinue && (
                <div className='fixed inset-x-0 bottom-0 z-50 border-t border-border bg-background px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]'>
                    <div className='mx-auto flex max-w-6xl justify-end md:px-4'>
                        <Button
                            type='button'
                            onClick={onContinue}
                            disabled={continuing}
                            className='h-auto min-h-11 w-full px-4 py-2 text-sm whitespace-normal sm:w-auto sm:text-base'
                        >
                            {continueLabel} <ArrowRight aria-hidden='true' />
                        </Button>
                    </div>
                </div>
            )}
        </div>
    );
}
