import { PageMasthead } from '@/components/app-chrome';
import { LinkButton } from '@/components/link-button';
import { EntryCtas } from '@/components/entry-ctas';
import { WeightChart } from '@/components/onboard/weight-chart';
import { PageShell } from '@/components/page-shell';
import { Button } from '@/components/ui/button';
import { useHydratedProfile } from '@/hooks/use-hydrated-profile';
import { namedBuildDraft, quizDraftToProfile } from '@/lib/quiz';
import { seoMeta } from '@/lib/seo';
import { useDraftProfileStore } from '@/stores/draft-profile';
import {
    CAT_KEYS,
    CAT_LABELS,
    NAMED_BUILD_IDS,
    NAMED_BUILDS,
    stancesForArchetype,
    tunersForArchetype,
    type NamedBuildId
} from '@draft-duck/core';
import { createFileRoute } from '@tanstack/react-router';
import { ChevronRight } from 'lucide-react';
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

function PresetRow({ id, disabled, onChoose }: { id: NamedBuildId; disabled: boolean; onChoose: () => void }) {
    const { label, need, punt } = NAMED_BUILDS[id];
    const focus = need.length ? need.map((cat) => CAT_LABELS[cat]).join(', ') : 'All categories equally';
    const punted = punt.length ? punt.map((cat) => CAT_LABELS[cat]).join(', ') : 'None';

    return (
        <li className='relative grid min-w-0 gap-x-8 gap-y-1 px-4 py-3 hover:bg-secondary/40 md:grid-cols-[minmax(0,1fr)_16rem] md:items-center md:pr-11'>
            <div className='min-w-0 pr-8 md:pr-0'>
                <h3 className='m-0 text-base font-semibold'>{label}</h3>
                <dl id={`preset-${id}-summary`} className='m-0 mt-1 flex flex-wrap gap-x-4 gap-y-1 text-sm'>
                    <div className='flex flex-wrap gap-x-1'>
                        <dt className='text-muted-foreground'>Focus on</dt>
                        <dd className='m-0 font-medium'>{focus}</dd>
                    </div>
                    <div className='flex flex-wrap gap-x-1'>
                        <dt className='text-muted-foreground'>Punt</dt>
                        <dd className='m-0 font-medium'>{punted}</dd>
                    </div>
                </dl>
            </div>
            <WeightChart
                enabledCats={CAT_KEYS}
                tuners={tunersForArchetype(id, CAT_KEYS)}
                stances={stancesForArchetype(id, CAT_KEYS)}
                variant='mini'
                compact
            />
            <Button
                type='button'
                variant='ghost'
                className='absolute inset-0 z-10 h-full w-full items-start justify-end rounded-none px-4 pt-4.5 text-primary hover:bg-transparent hover:text-primary focus-visible:ring-inset motion-safe:active:translate-y-0 md:items-center md:pt-0'
                aria-label={`Use ${label}`}
                aria-describedby={`preset-${id}-summary`}
                disabled={disabled}
                onClick={onChoose}
            >
                <ChevronRight aria-hidden='true' />
            </Button>
        </li>
    );
}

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
        <PageShell wide className='max-w-4xl pt-0 pb-6 md:pt-0 md:pb-8'>
            <PageMasthead />
            <div className='mt-5 mb-4 md:mt-7 md:mb-5'>
                <h1 className='mb-1 leading-tight text-balance'>Get your ducks in a row.</h1>
                <p className='m-0 max-w-[65ch] text-muted-foreground'>
                    Find a build that fits your Yahoo roster or choose your own category priorities.
                </p>
            </div>
            <EntryCtas />
            {(!hydrated || !profile) && (
                <LinkButton to='/team' className='mb-4'>
                    Check my Yahoo roster
                </LinkButton>
            )}
            <section aria-labelledby='builds-title' className='pb-4'>
                <div className='mb-3 flex flex-wrap items-center justify-between gap-x-4'>
                    <div>
                        <h2 id='builds-title' className='panel-title'>
                            Preset builds
                        </h2>
                        <p className='mt-1 mb-0 text-sm text-muted-foreground'>
                            Selecting a preset saves your build and opens Team. Yahoo still scores punted categories.
                        </p>
                    </div>
                    <div className='flex flex-wrap items-start gap-x-4'>
                        <div>
                            <LinkButton
                                to='/onboard'
                                search={{ start: 'not-sure' }}
                                variant='link'
                                className='justify-start px-0'
                                aria-describedby='find-build-description'
                            >
                                Find my build
                            </LinkButton>
                            <p id='find-build-description' className='m-0 mb-2 text-sm text-muted-foreground'>
                                Take a quick quiz about how you like to play.
                            </p>
                        </div>
                        <LinkButton
                            to='/onboard'
                            search={{ build: 'custom' }}
                            variant='link'
                            className='justify-start px-0'
                        >
                            Pick your punt
                        </LinkButton>
                    </div>
                </div>
                {saveError && (
                    <p role='alert' className='text-destructive'>
                        Couldn’t save your build. Check that browser storage is enabled and try again.
                    </p>
                )}
                <ul className='panel-surface m-0 list-none divide-y divide-border overflow-hidden p-0'>
                    {NAMED_BUILD_IDS.map((id) => (
                        <PresetRow key={id} id={id} disabled={!hydrated} onChoose={() => chooseBuild(id)} />
                    ))}
                </ul>
            </section>
        </PageShell>
    );
}
