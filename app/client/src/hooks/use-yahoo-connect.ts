import { yahooStartUrl } from '@/lib/api';
import { useEffect, useRef, useState } from 'react';

export const YAHOO_CLAIM_KEY = 'dd.yahooClaim';
export const YAHOO_SESSION_KEY = 'dd.yahooSession';
export const YAHOO_UNAVAILABLE_MESSAGE = 'Yahoo connection is unavailable. Try again in a moment.';

function base64url(bytes: Uint8Array) {
    return btoa(String.fromCharCode(...bytes))
        .replaceAll('+', '-')
        .replaceAll('/', '_')
        .replace(/=+$/, '');
}

export function hasYahooSession() {
    try {
        return Boolean(sessionStorage.getItem(YAHOO_SESSION_KEY));
    } catch {
        return false;
    }
}

/** Start the same-tab connection from the quiz or Team. Team completes the callback. */
export function useYahooConnect() {
    const launching = useRef(false);
    const [connecting, setConnecting] = useState(false);
    const [error, setError] = useState('');

    useEffect(() => {
        // The consent page can return with Back, restoring the opener without remounting it.
        function resetAfterBack(event: PageTransitionEvent) {
            if (!event.persisted || !launching.current) return;

            try {
                sessionStorage.removeItem(YAHOO_CLAIM_KEY);
            } catch {
                // The opener still needs to recover if storage is now blocked.
            }

            launching.current = false;
            setConnecting(false);
        }

        window.addEventListener('pageshow', resetAfterBack);
        return () => window.removeEventListener('pageshow', resetAfterBack);
    }, []);

    async function connect() {
        if (launching.current) return;

        launching.current = true;
        setConnecting(true);
        setError('');

        try {
            const claim = base64url(crypto.getRandomValues(new Uint8Array(32)));
            const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(claim));
            sessionStorage.setItem(YAHOO_CLAIM_KEY, claim);
            window.location.assign(yahooStartUrl(base64url(new Uint8Array(digest))));
        } catch {
            launching.current = false;
            setConnecting(false);
            setError(YAHOO_UNAVAILABLE_MESSAGE);
        }
    }

    return { connect, connecting, error };
}
