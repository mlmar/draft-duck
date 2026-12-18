import { HomePage } from '@/features/home/home-page';
import { seoMeta } from '@/shared/seo';
import { createFileRoute } from '@tanstack/react-router';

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
