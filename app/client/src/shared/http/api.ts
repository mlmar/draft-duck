const configuredApiUrl = import.meta.env.PUBLIC_API_URL;
export const API_URL = configuredApiUrl ?? 'http://localhost:3300';
const WARM_UP_COOLDOWN_MS = 60_000;
const WARM_UP_TIMEOUT_MS = 15_000;
let lastWarmUpAt: number | undefined;

export function warmApi(): void {
    // Require browser input so passive crawls and prerendering do not wake Cloud Run.
    if (
        !import.meta.env.PROD ||
        !configuredApiUrl ||
        typeof window === 'undefined' ||
        !navigator.userActivation?.hasBeenActive
    ) {
        return;
    }

    const now = performance.now();
    if (lastWarmUpAt !== undefined && now - lastWarmUpAt < WARM_UP_COOLDOWN_MS) return;
    lastWarmUpAt = now;

    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), WARM_UP_TIMEOUT_MS);

    void fetch(`${configuredApiUrl}/health`, {
        method: 'GET',
        credentials: 'omit',
        cache: 'no-store',
        signal: controller.signal
    })
        .catch(() => {
            // The user's own API request handles failures independently.
        })
        .finally(() => window.clearTimeout(timeout));
}
