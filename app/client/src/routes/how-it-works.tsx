import { LinkButton } from '@/components/link-button';
import { PageShell } from '@/components/page-shell';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { useHydratedProfile } from '@/hooks/use-hydrated-profile';
import { seoMeta } from '@/lib/seo';
import { Link, createFileRoute } from '@tanstack/react-router';
import { ArrowLeft, ArrowRight } from 'lucide-react';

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
    const { hydrated, profile } = useHydratedProfile();

    return (
        <PageShell className='gap-5 py-2 md:gap-6 md:py-4'>
            <nav aria-label='Page navigation' className='page-masthead'>
                <Link to='/' className='page-link'>
                    <ArrowLeft aria-hidden='true' className='size-4' /> Home
                </Link>
                <Link to='/draft' className='page-link'>
                    Draft board
                </Link>
            </nav>

            <header className='grid gap-2'>
                <h1 className='m-0 leading-tight'>How it works</h1>
                <p className='m-0 max-w-prose text-muted-foreground'>
                    Draft Duck helps you choose which fantasy basketball categories to focus on, see how your Yahoo
                    roster fits, and test changes before you make a move.
                </p>
            </header>
            <ol className='m-0 grid list-decimal gap-3 pl-6 marker:font-semibold marker:text-primary'>
                <li className='pl-1'>
                    <h2 className='panel-title'>Choose priorities</h2>
                    <p className='mt-1 mb-0 text-muted-foreground'>
                        Pick a preset or decide which categories to focus on.
                    </p>
                </li>
                <li className='pl-1'>
                    <h2 className='panel-title'>Connect Yahoo</h2>
                    <p className='mt-1 mb-0 text-muted-foreground'>
                        See where your roster ranks in each league category.
                    </p>
                </li>
                <li className='pl-1'>
                    <h2 className='panel-title'>Test a move</h2>
                    <p className='mt-1 mb-0 text-muted-foreground'>
                        Try a player swap in Draft Duck and see how your category ranks would change.
                    </p>
                </li>
            </ol>

            <Card className='gap-2'>
                <CardHeader>
                    <h2 className='panel-title tabular-nums'>BLK · Need · 6th of 8</h2>
                </CardHeader>
                <CardContent>
                    <p className='m-0 text-muted-foreground'>
                        Blocks are a priority, and your current roster rates rank sixth among eight teams with data.
                        Season rank can differ because it uses credited Yahoo totals.
                    </p>
                </CardContent>
            </Card>

            <div>
                {hydrated && profile ? (
                    <LinkButton to='/team'>
                        Open Team <ArrowRight aria-hidden='true' />
                    </LinkButton>
                ) : (
                    <LinkButton to='/onboard' search={{ start: 'not-sure' }}>
                        Find my build <ArrowRight aria-hidden='true' />
                    </LinkButton>
                )}
            </div>

            <section aria-labelledby='yahoo-data' className='grid gap-3 border-t border-border pt-4'>
                <h2 id='yahoo-data' className='panel-title scroll-mt-4'>
                    How we use Yahoo data
                </h2>
                <p className='m-0 text-muted-foreground'>
                    Draft Duck uses read-only access to your head-to-head categories league’s settings, rosters, stats,
                    and results. Your build stays in this browser.
                </p>
                <p className='m-0 text-muted-foreground'>
                    You can end your Yahoo connection from <strong>Sign out</strong> in Team. Make roster moves in
                    Yahoo.
                </p>
            </section>

            <div className='divide-y divide-border border-y border-border'>
                <details id='build-fit' className='scroll-mt-4'>
                    <summary className='min-h-11 cursor-pointer py-3 font-semibold'>How to read build fit</summary>
                    <div className='grid gap-2 pb-3 text-muted-foreground'>
                        <p className='m-0'>
                            <strong>Need</strong> gives a category more weight, <strong>Neutral</strong> keeps it in
                            play, and <strong>Punt</strong> gives it zero weight. Yahoo still scores every league
                            category.
                        </p>
                        <p className='m-0'>
                            <strong>Roster</strong> compares season rates across teams with available stats. Strong and
                            Weak mark the top and bottom thirds. <strong>This week</strong> and <strong>Season</strong>{' '}
                            use credited Yahoo results. Overall roster fit is an average of league percentiles weighted
                            by your saved priorities. Closest preset applies the same calculation to eligible presets
                            using your actual roster.
                        </p>
                    </div>
                </details>
                <details id='weekly-gaps' className='scroll-mt-4'>
                    <summary className='min-h-11 cursor-pointer py-3 font-semibold'>How to read weekly gaps</summary>
                    <p className='m-0 pb-3 text-muted-foreground'>
                        Try to swing BLK when you’re behind by 1 and that gap is within a quarter of the league’s range
                        this week. Consider conceding a weighted category when the deficit is at least half the range,
                        or a saved punt when you’re trailing. Fewer turnovers are better and shooting gaps use
                        percentage points.
                    </p>
                </details>
                <details id='roster-change' className='scroll-mt-4'>
                    <summary className='min-h-11 cursor-pointer py-3 font-semibold'>How scenarios work</summary>
                    <p className='m-0 pb-3 text-muted-foreground'>
                        Choose <strong>Try a scenario</strong> to replace a player and compare season rates and ranks
                        against the same league rosters. Where add/drop advice is available, Draft Duck can also check
                        free agents and waivers.
                    </p>
                </details>
            </div>
        </PageShell>
    );
}
