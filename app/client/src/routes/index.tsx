import { BuildCardFace } from '@/components/onboard/build-card-face';
import { PageShell } from '@/components/page-shell';
import { EntryCtas } from '@/components/entry-ctas';
import { Button } from '@/components/ui/button';
import { useHydratedProfile } from '@/hooks/use-hydrated-profile';
import { LinkButton } from '@/components/link-button';
import { namedBuildDraft, quizDraftToProfile } from '@/lib/quiz';
import { seoMeta } from '@/lib/seo';
import { useDraftProfileStore } from '@/stores/draft-profile';
import { CAT_KEYS, NAMED_BUILD_IDS, type NamedBuildId } from '@draft-duck/core';
import { createFileRoute } from '@tanstack/react-router';
import { ArrowRight, Compass, SlidersHorizontal } from 'lucide-react';
import { useState } from 'react';

export const Route = createFileRoute('/')({
    component: HomePage,
    head: () =>
        seoMeta({
            title: 'Yahoo Fantasy Basketball League Analysis | Draft Duck',
            description:
                'Choose a fantasy basketball build, then connect Yahoo to compare your roster, category ranks, and weekly matchups.',
            path: '/'
        })
});

function HomePage() {
    const { hydrated, profile } = useHydratedProfile();
    const navigate = Route.useNavigate();
    const setProfile = useDraftProfileStore((state) => state.setProfile);
    const [saveError, setSaveError] = useState(false);

    function chooseBuild(id: NamedBuildId) {
        try {
            setProfile(quizDraftToProfile(namedBuildDraft(id, profile)));
        } catch {
            setSaveError(true);
            return;
        }

        setSaveError(false);
        void navigate({ to: '/team' });
    }

    return (
        <PageShell wide className='max-w-6xl'>
            <div className='grid gap-8 py-4 md:grid-cols-[1.1fr_1fr] md:items-center md:gap-16 md:py-8'>
                <div>
                    <h1 className='max-w-lg text-4xl leading-[1.08] tracking-[-0.03em] md:text-6xl'>
                        Get your ducks
                        <br className='hidden md:block' /> in a row.
                    </h1>
                    <p className='mt-5 mb-2 text-xl font-medium'>
                        Find a build for your Yahoo Fantasy Basketball team.
                    </p>
                </div>
                <div className='rounded-xl border border-border bg-card p-6 md:p-8'>
                    <h2 className='mb-4 text-2xl'>
                        {hydrated && profile ? 'Your build is ready.' : 'Start with your style.'}
                    </h2>
                    <EntryCtas inline />
                    <p className='mb-6 text-muted-foreground'>
                        Answer a few category questions to find a build that fits how you want to play.
                    </p>
                    <LinkButton
                        to='/onboard'
                        search={{ start: 'not-sure' }}
                        size='lg'
                        variant={hydrated && profile ? 'outline' : 'default'}
                        className='w-full justify-between'
                    >
                        <span className='inline-flex items-center gap-2'>
                            <Compass aria-hidden='true' /> Find my build
                        </span>
                        <ArrowRight aria-hidden='true' />
                    </LinkButton>
                    <div className='mt-5 border-t border-border pt-4'>
                        <LinkButton
                            to='/onboard'
                            search={{ build: 'custom' }}
                            variant='ghost'
                            className='w-full justify-between px-4 text-primary'
                        >
                            <span className='inline-flex items-center gap-2'>
                                <SlidersHorizontal aria-hidden='true' /> Pick your punt
                            </span>
                            <ArrowRight aria-hidden='true' />
                        </LinkButton>
                        <p className='mb-0 px-4 text-sm text-muted-foreground'>
                            Set your own priorities. Punting is optional.
                        </p>
                    </div>
                </div>
            </div>
            <section aria-labelledby='builds-title' className='mt-8 border-t border-border pt-8 md:mt-12'>
                <div className='mb-5 flex flex-wrap items-baseline justify-between gap-2'>
                    <h2 id='builds-title' className='mb-0'>
                        Already have a build in mind?
                    </h2>
                    <p className='mb-0 text-sm text-muted-foreground'>Choose a build to continue to Yahoo.</p>
                </div>
                {saveError && (
                    <p role='alert' className='text-destructive'>
                        Couldn’t save your build. Check that browser storage is enabled and try again.
                    </p>
                )}
                <div className='grid gap-3 md:grid-cols-2 lg:grid-cols-3'>
                    {NAMED_BUILD_IDS.map((id) => {
                        // Keep the button name concise and announce exact category weights as its description.
                        const titleId = `build-${id}-title`;
                        const helperId = `build-${id}-helper`;
                        const weightSummaryId = `build-${id}-weights`;
                        return (
                            <Button
                                key={id}
                                type='button'
                                disabled={!hydrated}
                                onClick={() => chooseBuild(id)}
                                variant='outline'
                                aria-labelledby={`${titleId} ${helperId}`}
                                aria-describedby={weightSummaryId}
                                className='relative h-auto min-h-28 w-full flex-col items-start gap-3 bg-card p-4 text-left whitespace-normal hover:border-primary/40 hover:bg-card'
                            >
                                <span className='grid min-w-0 w-full gap-2'>
                                    <BuildCardFace
                                        id={id}
                                        enabledCats={CAT_KEYS}
                                        titleId={titleId}
                                        helperId={helperId}
                                        weightSummaryId={weightSummaryId}
                                    />
                                </span>
                                <ArrowRight
                                    aria-hidden='true'
                                    className='absolute right-4 top-4 text-muted-foreground'
                                />
                            </Button>
                        );
                    })}
                </div>
            </section>
        </PageShell>
    );
}
