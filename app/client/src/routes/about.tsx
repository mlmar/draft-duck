import { EntryCtas } from '@/components/entry-ctas';
import { LinkButton } from '@/components/link-button';
import { PageShell } from '@/components/page-shell';
import { seoMeta } from '@/lib/seo';
import { createFileRoute } from '@tanstack/react-router';

export const Route = createFileRoute('/about')({
    component: AboutPage,
    head: () =>
        seoMeta({
            title: 'About Draft Duck | Yahoo Fantasy Basketball Roster Analysis',
            description:
                'Draft Duck helps fantasy basketball managers set category priorities and see how their Yahoo roster fits their build.',
            path: '/about'
        })
});

function AboutPage() {
    return (
        <PageShell>
            <h1 className='mb-3'>About Draft Duck</h1>
            <p>
                Draft Duck helps you choose the categories you want to compete in, see how your Yahoo Fantasy Basketball
                roster fits those priorities, and compare possible roster changes.
            </p>
            <p className='mb-5'>
                Your build stays in this browser. You can connect Yahoo when you’re ready to see your roster.
            </p>
            <div className='mb-6'>
                <LinkButton to='/how-it-works' variant='outline'>
                    How it works
                </LinkButton>
            </div>
            <EntryCtas />
        </PageShell>
    );
}
