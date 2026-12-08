import { LinkButton } from '@/components/link-button';
import { PageShell } from '@/components/page-shell';
import { viteBase } from '@/lib/base-path';
import { seoMeta } from '@/lib/seo';
import { createFileRoute } from '@tanstack/react-router';

export const Route = createFileRoute('/about')({
    component: AboutRedirect,
    head: () => {
        const guideUrl = `${viteBase(import.meta.env.PUBLIC_BASE_PATH)}how-it-works`;
        const guideMeta = seoMeta({
            title: 'About Draft Duck has moved',
            description: 'Learn how Draft Duck helps you analyze your Yahoo roster.',
            path: '/how-it-works'
        });

        // Pages serves prerendered HTML directly, so the old URL redirects without a server or JavaScript.
        return { ...guideMeta, meta: [...guideMeta.meta, { httpEquiv: 'refresh', content: `0; url=${guideUrl}` }] };
    }
});

function AboutRedirect() {
    return (
        <PageShell>
            <h1 className='mb-3'>About Draft Duck has moved</h1>
            <div>
                <LinkButton to='/how-it-works'>How it works</LinkButton>
            </div>
        </PageShell>
    );
}
