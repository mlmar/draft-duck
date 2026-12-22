import { PageMasthead } from '@/shared/ui/app-chrome';
import { LinkButton } from '@/shared/ui/link-button';
import { PageShell } from '@/shared/ui/page-shell';
import { Card, CardContent, CardHeader } from '@/shared/ui/card';
import { useHydratedProfile } from '@/build/persistence/use-hydrated-profile';
import { seoMeta } from '@/shared/seo';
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
    const { hydrated, profile } = useHydratedProfile();

    return (
        <PageShell className='gap-5 py-2 md:gap-6 md:py-4'>
            <PageMasthead backToHome />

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
                        Start with a preset, answer a few questions or choose your own priorities. Your build stays in
                        this browser.
                    </p>
                </li>
                <li className='pl-1'>
                    <h2 className='panel-title'>Connect Yahoo</h2>
                    <p className='mt-1 mb-0 text-muted-foreground'>
                        Connect a Yahoo NBA head-to-head categories league to see how your roster compares with the
                        other teams.
                    </p>
                </li>
                <li className='pl-1'>
                    <h2 className='panel-title'>Test a move</h2>
                    <p className='mt-1 mb-0 text-muted-foreground'>
                        Preview a player swap and see which categories you gain or give up. Make the actual move in
                        Yahoo.
                    </p>
                </li>
            </ol>

            <Card className='gap-2'>
                <CardHeader>
                    <h2 className='panel-title tabular-nums'>Blocks rank 6th out of 8</h2>
                </CardHeader>
                <CardContent>
                    <p className='m-0 text-muted-foreground'>
                        Five teams have a higher blocks rate than your current roster. Open the Blocks row under Current
                        roster rankings to compare your rate with the median of the other teams. If blocks are a
                        priority, try a swap and check what it costs you in other categories.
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
                    and results. Draft Duck can’t change your lineup or make transactions.
                </p>
                <p className='m-0 text-muted-foreground'>
                    You can end your Yahoo connection from <strong>Sign out</strong> in Team.
                </p>
            </section>

            <div className='divide-y divide-border border-y border-border'>
                <details id='roster-rates' className='scroll-mt-4'>
                    <summary className='min-h-11 cursor-pointer py-3 font-semibold'>How to read your roster</summary>
                    <div className='grid gap-2 pb-3 text-muted-foreground'>
                        <p className='m-0'>
                            <strong>Roster</strong> compares the season per-game averages of players on each team today.
                            A trade can change those rates immediately. <strong>Season</strong> ranks the totals Yahoo
                            recorded for each team, including games before the trade.
                        </p>
                        <p className='m-0'>
                            The gap compares your rate with the median of other eligible rosters. A positive gap favors
                            you. For example, 46% shooting against 43% is a lead of three percentage points. A dash
                            means there isn’t enough data for a comparison.
                        </p>
                        <p className='m-0'>
                            Each player can show up to three strengths compared with your roster. Green up arrows
                            highlight strengths in categories you weight above Neutral. Rose down arrows flag those
                            priorities where the player trails your roster.
                        </p>
                    </div>
                </details>
                <details id='build-fit' className='scroll-mt-4'>
                    <summary className='min-h-11 cursor-pointer py-3 font-semibold'>How to read build fit</summary>
                    <div className='grid gap-2 pb-3 text-muted-foreground'>
                        <p className='m-0'>
                            <strong>Need</strong> gives a category more weight than <strong>Neutral</strong>.{' '}
                            <strong>Punt</strong> gives it zero weight in your fit score. Yahoo still scores every
                            league category.
                        </p>
                        <p className='m-0'>
                            Your fit score averages your league percentiles using those weights. Strong and Weak mark
                            the top and bottom thirds. If a weighted category lacks a comparison, fit is unavailable.
                        </p>
                        <p className='m-0'>
                            <strong>Your Build</strong> uses your saved priorities. <strong>Best fit</strong> identifies
                            the highest-scoring preset for your roster. Use <strong>Compare builds</strong> to preview
                            alternatives before applying one.
                        </p>
                    </div>
                </details>
                <details id='weekly-gaps' className='scroll-mt-4'>
                    <summary className='min-h-11 cursor-pointer py-3 font-semibold'>How to read weekly gaps</summary>
                    <div className='grid gap-2 pb-3 text-muted-foreground'>
                        <p className='m-0'>
                            Choose a week in <strong>Matchup</strong> to compare weekly totals. Season series counts
                            earlier meetings with that opponent. A first meeting shows 0-0. If we can’t verify the
                            record, you can still read the matchup and use Refresh to try again.
                        </p>
                        <p className='m-0'>
                            Choose a completed week in <strong>Season</strong> to see cumulative rankings through that
                            week. Each view remembers its own week until you switch leagues or leave Team.
                        </p>
                        <p className='m-0'>
                            Bold marks the category winner. Green means you lead and rose means you trail. Fewer
                            turnovers are better, so 10 turnovers against 12 gives you a gap of +2.
                        </p>
                        <p className='m-0'>
                            Stronger shading means a larger gap compared with the difference between the highest and
                            lowest league totals in that category. We need at least four teams with data, including both
                            teams in your matchup. Ties and gaps we can’t measure stay unshaded. If Yahoo awards a
                            category even though the displayed totals look tied, we use Yahoo’s decision and leave the
                            gap unshaded.
                        </p>
                    </div>
                </details>
                <details id='roster-change' className='scroll-mt-4'>
                    <summary className='min-h-11 cursor-pointer py-3 font-semibold'>How scenarios work</summary>
                    <div className='grid gap-2 pb-3 text-muted-foreground'>
                        <p className='m-0'>
                            Choose <strong>Test a swap</strong> to preview a replacement. Compare the new rates and
                            ranks with your actual roster against the same league opponents. Only scores based on the
                            same categories and teams can be compared.
                        </p>
                        <p className='m-0'>
                            Reset the scenario to try another combination or close it to discard your changes. Your
                            Yahoo roster stays the same.
                        </p>
                    </div>
                </details>
            </div>
        </PageShell>
    );
}
