import { PageMasthead } from '@/shared/ui/app-chrome';
import { YahooConnection } from '@/features/team/connection/yahoo-connection';
import { PageShell } from '@/shared/ui/page-shell';
import { useHydratedProfile } from '@/build/persistence/use-hydrated-profile';
import { seoMeta } from '@/shared/seo';
import { createFileRoute } from '@tanstack/react-router';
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

    if (hydrated) return <YahooConnection profile={profile} />;

    return (
        <PageShell wide className='max-w-4xl pt-0 pb-6 md:pt-0 md:pb-8'>
            <PageMasthead backToHome />
            <p className='mt-5 md:mt-7' role='status'>
                Loading your build…
            </p>
        </PageShell>
    );
}
