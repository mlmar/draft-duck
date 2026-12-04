import { Link } from '@tanstack/react-router';

const HOW_IT_WORKS_LINK = { to: '/how-it-works', label: 'How it works' } as const;

const PRIMARY_LINKS = [
    { to: '/team', label: 'Team' },
    { to: '/draft', label: 'Draft board' },
    HOW_IT_WORKS_LINK
] as const;

const SITE_LINKS = [{ to: '/', label: 'Home' }, HOW_IT_WORKS_LINK, { to: '/about', label: 'About' }] as const;

const linkClass = 'flex min-h-11 items-center text-muted-foreground hover:text-foreground';

export function AppHeader({ focused = false }: { focused?: boolean }) {
    return (
        <header className='border-b border-border bg-card'>
            <div className='mx-auto flex min-h-12 max-w-[88rem] flex-wrap items-center justify-between gap-x-4 px-4 md:px-8'>
                <Link
                    to='/'
                    className='flex min-h-11 items-center text-lg font-semibold tracking-tight whitespace-nowrap text-foreground'
                    aria-label='Draft Duck home'
                >
                    draft duck
                </Link>
                {!focused ? (
                    <nav
                        aria-label='Main navigation'
                        className='flex items-center gap-3 text-sm whitespace-nowrap sm:gap-4'
                    >
                        {PRIMARY_LINKS.map(({ to, label }) => (
                            <Link
                                key={to}
                                to={to}
                                className={linkClass}
                                activeProps={{ className: 'font-medium text-primary' }}
                            >
                                {label}
                            </Link>
                        ))}
                    </nav>
                ) : (
                    <span className='text-sm text-muted-foreground'>Find your build</span>
                )}
            </div>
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
