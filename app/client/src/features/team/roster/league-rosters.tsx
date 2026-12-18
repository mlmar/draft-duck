import { orderedLeagueCategories } from '@/shared/categories/category-order';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/shared/ui/table';
import type { YahooLeague, YahooRoster } from '@draft-duck/core';
import type { ReactNode } from 'react';
import { wrappingHeading } from '../workspace/result-table';

function Roster({ team }: { team: YahooRoster }) {
    if (team.players.length === 0) {
        return <p className='text-muted-foreground'>No players on this roster.</p>;
    }

    return (
        <Table containerLabel={`${team.name} roster`} className='table-fixed'>
            <colgroup>
                <col />
                <col className='w-16' />
                <col className='w-32 sm:w-48' />
            </colgroup>
            <TableHeader className='bg-muted'>
                <TableRow>
                    <TableHead scope='col'>Player</TableHead>
                    <TableHead scope='col'>Slot</TableHead>
                    <TableHead scope='col' className={wrappingHeading}>
                        Eligible positions
                    </TableHead>
                </TableRow>
            </TableHeader>
            <TableBody>
                {team.players.map((player) => (
                    <TableRow key={player.playerKey}>
                        <TableHead scope='row' className='h-auto py-2 font-medium whitespace-normal wrap-anywhere'>
                            {player.name}
                        </TableHead>
                        <TableCell className='whitespace-normal wrap-anywhere'>{player.position ?? '—'}</TableCell>
                        <TableCell className='whitespace-normal wrap-anywhere'>
                            {player.eligiblePositions.join(', ') || '—'}
                        </TableCell>
                    </TableRow>
                ))}
            </TableBody>
        </Table>
    );
}

/** Put the selected roster workspace before the other teams and league settings. */
export function LeagueRosters({ league, children }: { league: YahooLeague; children: ReactNode }) {
    const otherTeams = league.teams.filter((team) => team.teamKey !== league.userTeamKey);

    return (
        <div className='grid min-w-0 grid-cols-1 gap-6'>
            {children}

            {otherTeams.length > 0 && (
                <section aria-labelledby='league-rosters-title'>
                    <h3 id='league-rosters-title' className='panel-title mb-2'>
                        Other league rosters
                    </h3>
                    <div className='panel-surface divide-y divide-border'>
                        {otherTeams.map((team) => (
                            <details key={team.teamKey} className='panel-inset'>
                                <summary
                                    className='min-h-11 list-inside cursor-pointer wrap-anywhere py-2.5 font-medium'
                                    title={team.name}
                                >
                                    {team.name}
                                </summary>
                                <div className='pb-3'>
                                    <Roster team={team} />
                                </div>
                            </details>
                        ))}
                    </div>
                </section>
            )}

            <section aria-labelledby='league-settings-title' className='md:panel-surface md:panel-inset md:py-4'>
                <h3 id='league-settings-title' className='panel-title mb-2'>
                    League settings
                </h3>
                <dl className='m-0 grid gap-3 text-sm'>
                    <div>
                        <dt className='font-medium'>Scoring categories</dt>
                        <dd className='m-0 text-muted-foreground'>
                            {orderedLeagueCategories(league.categories)
                                .map((category) => category.label)
                                .join(', ') || 'Unavailable'}
                        </dd>
                    </div>
                    <div>
                        <dt className='font-medium'>Roster slots</dt>
                        <dd className='m-0 text-muted-foreground'>
                            {league.rosterPositions.map(({ position, count }) => `${count} ${position}`).join(', ') ||
                                'Unavailable'}
                        </dd>
                    </div>
                </dl>
            </section>
        </div>
    );
}
