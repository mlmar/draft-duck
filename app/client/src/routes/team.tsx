import { YahooConnection } from '@/components/team/yahoo-connection';
import { PageShell } from '@/components/page-shell';
import { useHydratedProfile } from '@/hooks/use-hydrated-profile';
import { seoMeta } from '@/lib/seo';
import { createFileRoute, Link, Navigate } from '@tanstack/react-router';
import { ArrowLeft } from 'lucide-react';
import { useEffect } from 'react';

const LEGACY_TEAM_ROSTER_KEY = 'dd.teamRoster';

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
            localStorage.removeItem(LEGACY_TEAM_ROSTER_KEY);
        } catch {
            // Restricted storage must not prevent the workspace from opening.
        }
    }, []);

    if (hydrated && !profile) return <Navigate to='/' replace />;

    return (
        <PageShell wide className='grid grid-cols-1 content-start gap-3 pt-0 pb-6 md:gap-4 md:pt-0 md:pb-8'>
            <nav aria-label='Page navigation' className='page-masthead flex-wrap gap-x-3'>
                <Link to='/' className='page-link'>
                    <ArrowLeft aria-hidden='true' className='size-4' /> Home
                </Link>
                <Link to='/how-it-works' className='page-link'>
                    How it works
                </Link>
                <Link to='/draft' className='page-link'>
                    Draft board
                </Link>
            </nav>
            {hydrated && profile ? <YahooConnection profile={profile} /> : <p role='status'>Loading your build…</p>}
        </PageShell>
    );
}
