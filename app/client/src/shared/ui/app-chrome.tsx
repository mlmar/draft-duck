import { cn } from '@/shared/utils';
import { Link } from '@tanstack/react-router';
import { ArrowLeft } from 'lucide-react';

const HOW_IT_WORKS_LINK = { to: '/how-it-works', label: 'How it works' } as const;

const SITE_LINKS = [{ to: '/', label: 'Home' }, HOW_IT_WORKS_LINK] as const;

const linkClass = 'flex min-h-11 items-center text-muted-foreground hover:text-foreground';

export function PageMasthead({ backToHome = false, className }: { backToHome?: boolean; className?: string }) {
    const wordmarkClass = 'text-lg font-bold tracking-tight whitespace-nowrap';

    return (
        <nav aria-label='Page navigation' className={cn('page-masthead', className)}>
            {backToHome ? (
                <Link to='/' className={cn('page-link text-foreground', wordmarkClass)} aria-label='Draft Duck home'>
                    <ArrowLeft aria-hidden='true' className='size-4' /> draft duck
                </Link>
            ) : (
                <span className={wordmarkClass}>draft duck</span>
            )}
            <Link to={HOW_IT_WORKS_LINK.to} className='page-link' activeOptions={{ exact: true }}>
                {HOW_IT_WORKS_LINK.label}
            </Link>
        </nav>
    );
}

export function AppHeader({ focused = false }: { focused?: boolean }) {
    const mastheadClass = 'mx-auto max-w-[88rem] border-b-0 px-4 md:px-8';

    return (
        <header className='border-b border-border bg-card'>
            {focused ? (
                <div className={cn('page-masthead', mastheadClass)}>
                    <Link
                        to='/'
                        className='flex min-h-11 items-center text-lg font-semibold tracking-tight whitespace-nowrap text-foreground'
                        aria-label='Draft Duck home'
                    >
                        draft duck
                    </Link>
                    <span className='text-sm text-muted-foreground'>Find your build</span>
                </div>
            ) : (
                <PageMasthead backToHome className={mastheadClass} />
            )}
        </header>
    );
}

// Public pages share quiet supporting links.
export function AppFooter() {
    return (
        <footer className='mt-auto border-t border-border bg-background pt-4 pb-[max(1rem,env(safe-area-inset-bottom))]'>
            <div className='mx-auto flex max-w-[88rem] flex-wrap items-center gap-x-5 gap-y-1 px-4 md:px-8'>
                <nav aria-label='Footer navigation' className='flex flex-wrap items-center gap-x-5'>
                    {SITE_LINKS.map((link) => (
                        <Link
                            key={link.to}
                            to={link.to}
                            className={linkClass}
                            activeProps={{ className: 'font-medium text-foreground' }}
                        >
                            {link.label}
                        </Link>
                    ))}
                </nav>
            </div>
        </footer>
    );
}
