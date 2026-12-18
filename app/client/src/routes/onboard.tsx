import { OnboardQuiz } from '@/features/onboarding/onboard-quiz';
import { PageShell } from '@/shared/ui/page-shell';
import { warmApi } from '@/shared/http/api';
import { seoMeta } from '@/shared/seo';
import { searchString } from '@/shared/search';
import { ARCHETYPE_IDS, type ArchetypeId } from '@draft-duck/core';
import { createFileRoute } from '@tanstack/react-router';
import { useEffect } from 'react';

export type OnboardSearch = {
    build?: ArchetypeId;
    start?: 'not-sure';
};

function isArchetypeId(value: string): value is ArchetypeId {
    return (ARCHETYPE_IDS as readonly string[]).includes(value);
}

export const Route = createFileRoute('/onboard')({
    validateSearch: (search: Record<string, unknown>): OnboardSearch => {
        const build = searchString(search.build);
        const start = searchString(search.start);
        return {
            build: build && isArchetypeId(build) ? build : undefined,
            start: start === 'not-sure' ? start : undefined
        };
    },
    component: OnboardPage,
    head: () =>
        seoMeta({
            title: 'Build Your Fantasy Basketball Categories | Draft Duck',
            description: 'Choose a fantasy basketball category build and set priorities for your Yahoo team.',
            path: '/onboard',
            noIndex: true
        })
});

function OnboardPage() {
    useEffect(() => {
        warmApi();
    }, []);

    return (
        <PageShell inset='quiz' wide className='py-3 md:py-6'>
            <OnboardQuiz />
        </PageShell>
    );
}
