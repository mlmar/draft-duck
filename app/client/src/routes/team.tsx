import { YahooConnection } from '@/components/team/yahoo-connection';
import { PageShell } from '@/components/page-shell';
import { useHydratedProfile } from '@/hooks/use-hydrated-profile';
import { seoMeta } from '@/lib/seo';
import { TEAM_ROSTER_STORAGE_KEY } from '@draft-duck/core';
import { createFileRoute, Navigate } from '@tanstack/react-router';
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

function TeamPage() {
    const { hydrated, profile } = useHydratedProfile();

    useEffect(() => {
        try {
            localStorage.removeItem(TEAM_ROSTER_STORAGE_KEY);
        } catch {
            // Restricted storage must not prevent the workspace from opening.
        }
    }, []);

    if (hydrated && !profile) return <Navigate to='/' replace />;

    return (
        <PageShell wide className='grid grid-cols-1 content-start gap-5 py-5 md:py-8'>
            <h1 className='m-0 text-2xl font-semibold tracking-tight md:text-3xl'>Team</h1>
            {hydrated && profile ? <YahooConnection profile={profile} /> : <p role='status'>Loading your build…</p>}
        </PageShell>
    );
}
