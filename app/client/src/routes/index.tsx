import { LinkButton } from '@/components/link-button';
import { EntryCtas } from '@/components/entry-ctas';
import { WeightChart } from '@/components/onboard/weight-chart';
import { PageShell } from '@/components/page-shell';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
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
import { Link, createFileRoute } from '@tanstack/react-router';
import { ArrowRight, ChevronDown } from 'lucide-react';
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

// Keep the comparison visible and let visitors inspect weights without selecting the preset.
function PresetCard({ id, disabled, onChoose }: { id: NamedBuildId; disabled: boolean; onChoose: () => void }) {
    const { label, need, punt } = NAMED_BUILDS[id];
    const focus = need.length ? need.map((cat) => CAT_LABELS[cat]).join(', ') : 'All categories equally';
    const punted = punt.length ? punt.map((cat) => CAT_LABELS[cat]).join(', ') : 'None';

    return (
        <Card className='h-full min-w-0 gap-2 pt-0'>
            <CardHeader className='bg-foreground py-2.5'>
                <h3 className='panel-title text-background'>{label}</h3>
            </CardHeader>
            <CardContent className='grid flex-1 content-start gap-1'>
                <dl className='m-0 divide-y divide-border border-b border-border text-sm'>
                    <div className='grid grid-cols-[5rem_minmax(0,1fr)] items-baseline gap-2 py-1.5'>
                        <dt className='text-muted-foreground'>Focus on</dt>
                        <dd className='m-0 font-semibold'>{focus}</dd>
                    </div>
                    <div className='grid grid-cols-[5rem_minmax(0,1fr)] items-baseline gap-2 py-1.5'>
                        <dt className='text-muted-foreground'>Punt</dt>
                        <dd className='m-0 font-semibold'>{punted}</dd>
                    </div>
                </dl>
                <details className='group min-w-0'>
                    <summary
                        className='flex min-h-11 w-fit cursor-pointer list-none items-center gap-2 text-sm font-medium text-muted-foreground hover:text-foreground marker:hidden [&::-webkit-details-marker]:hidden'
                        aria-label={`${label} category weights`}
                    >
                        <ChevronDown aria-hidden='true' className='size-4 group-open:rotate-180' />
                        Category weights
                    </summary>
                    <div className='pb-2'>
                        <WeightChart
                            enabledCats={CAT_KEYS}
                            tuners={tunersForArchetype(id, CAT_KEYS)}
                            stances={stancesForArchetype(id, CAT_KEYS)}
                            variant='mini'
                            compact
                        />
                    </div>
                </details>
            </CardContent>
            <CardContent className='mt-auto'>
                <Button
                    type='button'
                    variant='outline'
                    disabled={disabled}
                    onClick={onChoose}
                    className='w-full justify-between'
                >
                    Choose {label} <ArrowRight aria-hidden='true' />
                </Button>
            </CardContent>
        </Card>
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
        <PageShell wide className='max-w-6xl py-2 md:py-4'>
            <header className='flex flex-wrap items-center justify-between gap-x-4 border-b border-border'>
                <span className='text-lg font-bold tracking-tight'>draft duck</span>
                <nav aria-label='About Draft Duck' className='flex flex-wrap gap-x-4 sm:gap-x-6'>
                    <Link to='/how-it-works' className='page-link'>
                        How it works
                    </Link>
                    <Link to='/about' className='page-link'>
                        About
                    </Link>
                </nav>
            </header>
            <div className='mt-5 mb-4 md:mt-7 md:mb-5'>
                <h1 className='mb-2 leading-tight text-balance'>Choose a build for your Yahoo team</h1>
                <p className='m-0 max-w-[65ch] text-muted-foreground'>
                    Punting leaves a category out of your build priorities. Yahoo still scores it in your league.
                </p>
            </div>
            <EntryCtas inline />
            <section aria-labelledby='builds-title' className='pb-4'>
                <div className='mb-3 flex flex-wrap items-center justify-between gap-x-4'>
                    <h2 id='builds-title' className='panel-title'>
                        Preset builds
                    </h2>
                    <div className='flex flex-wrap gap-x-4'>
                        <LinkButton
                            to='/onboard'
                            search={{ start: 'not-sure' }}
                            variant='link'
                            className='justify-start px-0 text-sm'
                        >
                            Find my build
                        </LinkButton>
                        <LinkButton
                            to='/onboard'
                            search={{ build: 'custom' }}
                            variant='link'
                            className='justify-start px-0 text-sm'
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
                <ul className='m-0 grid list-none gap-3 p-0 md:grid-cols-2 lg:grid-cols-3'>
                    {NAMED_BUILD_IDS.map((id) => (
                        <li key={id} className='min-w-0'>
                            <PresetCard id={id} disabled={!hydrated} onChoose={() => chooseBuild(id)} />
                        </li>
                    ))}
                </ul>
            </section>
        </PageShell>
    );
}
