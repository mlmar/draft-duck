import { LinkButton } from '@/components/link-button';
import { PageShell } from '@/components/page-shell';
import { useHydratedProfile } from '@/hooks/use-hydrated-profile';
import { seoMeta } from '@/lib/seo';
import { createFileRoute } from '@tanstack/react-router';
import { ArrowRight } from 'lucide-react';

export const Route = createFileRoute('/how-it-works')({
    component: HowItWorksPage,
    head: () =>
        seoMeta({
            title: 'How Yahoo Roster Analysis Works | Draft Duck',
            description:
                'See what Draft Duck reads from Yahoo Fantasy Basketball and how to use category priorities to assess your roster and test changes.',
            path: '/how-it-works'
        })
});

function HowItWorksPage() {
    const { profile } = useHydratedProfile();

    return (
        <PageShell className='gap-7 py-6 md:gap-8 md:py-9'>
            <header>
                <h1 className='mb-2'>How Draft Duck reads your roster</h1>
                <p className='m-0 max-w-[65ch] text-lg text-muted-foreground'>
                    Set your category priorities, connect Yahoo, and see where your roster helps your build and where it
                    could use a change.
                </p>
            </header>

            <section aria-labelledby='yahoo-data' className='border-t border-border pt-5'>
                <h2 id='yahoo-data' className='mb-2'>
                    What Draft Duck reads from Yahoo
                </h2>
                <p>
                    You sign in on Yahoo and grant read-only Fantasy access. Draft Duck uses that access to find your
                    NBA leagues and read the selected league’s settings, rosters, player stats, and results. Analysis
                    supports head-to-head categories leagues.
                </p>
                <p className='m-0'>
                    Your build stays in this browser. Use <strong>Sign out</strong> in Team to end your Draft Duck Yahoo
                    session. Yahoo handles all roster moves.
                </p>
            </section>

            <section aria-labelledby='build-fit' className='border-t border-border pt-5'>
                <h2 id='build-fit' className='mb-2'>
                    How to read build fit
                </h2>
                <p>
                    A punt build gives up weight in one or more categories to focus on others. <strong>Need</strong>{' '}
                    gives a category more weight, <strong>Neutral</strong> keeps it in play, and <strong>Punt</strong>{' '}
                    gives it zero weight in your build. Yahoo still scores every category your league uses. A balanced
                    build can keep all categories in play.
                </p>
                <p>
                    <strong>Roster</strong> compares your current players with other rosters in your league using Yahoo
                    season rates. Strong and Weak mark the top and bottom thirds. <strong>This week</strong> and{' '}
                    <strong>Season</strong> show results Yahoo has credited. When stats are incomplete, ranks use the
                    teams with available data.
                </p>
                <aside className='rounded-xl border border-border bg-card px-4 py-3' aria-labelledby='fit-example'>
                    <h3 id='fit-example' className='mb-1 text-base'>
                        Example build insight
                    </h3>
                    <p className='m-0'>
                        If your roster ranks 10th of 12 in blocks and you marked blocks <strong>Need</strong>, blocks
                        are a gap worth testing a move for. A low free-throw rank carries no weight in a build that
                        punts free throws.
                    </p>
                </aside>
            </section>

            <section aria-labelledby='roster-change' className='border-t border-border pt-5'>
                <h2 id='roster-change' className='mb-2'>
                    How to test a roster change
                </h2>
                <p className='m-0'>
                    Choose <strong>Try a scenario</strong> and replace a player to see how category rates and ranks
                    would move against the same league rosters. The comparison uses season rates and leaves your Yahoo
                    roster untouched. Where add/drop advice is available, you can also ask Draft Duck to check free
                    agents and waivers for possible moves.
                </p>
            </section>

            <div>
                {profile ? (
                    <LinkButton to='/team'>
                        Open Team <ArrowRight aria-hidden='true' />
                    </LinkButton>
                ) : (
                    <LinkButton to='/onboard' search={{ start: 'not-sure' }}>
                        Find my build <ArrowRight aria-hidden='true' />
                    </LinkButton>
                )}
            </div>
        </PageShell>
    );
}
