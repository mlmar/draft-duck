import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

export default defineConfig({
    resolve: {
        alias: {
            '@': fileURLToPath(new URL('./src', import.meta.url))
        }
    },
    test: {
        environment: 'node',
        // Client models and build scripts run without a DOM. Verify rendered interactions in the browser.
        include: ['src/**/*.test.ts', 'scripts/**/*.test.ts']
    }
});
