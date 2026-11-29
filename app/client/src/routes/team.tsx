import { LinkButton } from '@/components/link-button';
import { YahooConnection } from '@/components/team/yahoo-connection';
import { PageShell } from '@/components/page-shell';
import { seoMeta } from '@/lib/seo';
import { TEAM_ROSTER_STORAGE_KEY } from '@draft-duck/core';
import { createFileRoute } from '@tanstack/react-router';
import { useEffect } from 'react';

/** Team restores its Yahoo session from the current browser tab. */
export const Route = createFileRoute('/team')({
    ssr: false,
    component: TeamPage,
    head: () =>
        seoMeta({
            title: 'Team | Draft Duck',
            description: 'Review your Yahoo Fantasy Basketball roster, category ranks, and current matchup.',
            path: '/team',
            noIndex: true
        })
});

/** The public board stays available alongside the private Yahoo workspace. */
function TeamPage() {
    useEffect(() => {
        try {
            localStorage.removeItem(TEAM_ROSTER_STORAGE_KEY);
        } catch {
            // Restricted storage must not prevent the workspace from opening.
        }
    }, []);

    return (
        <PageShell wide className='grid content-start gap-5 py-5 md:py-8'>
            <div className='flex flex-wrap items-center justify-between gap-3'>
                <h1 className='m-0 text-2xl font-semibold tracking-tight md:text-3xl'>Team</h1>
                <LinkButton to='/draft' search={{}} variant='outline'>
                    View draft board
                </LinkButton>
            </div>
            <YahooConnection />
        </PageShell>
    );
}
