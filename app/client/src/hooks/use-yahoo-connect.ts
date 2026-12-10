import { deleteYahooSession, exchangeYahooTicket, warmApi, yahooStartUrl } from '@/lib/api';
import { isYahooSessionExpired, YAHOO_QUERIES } from '@/lib/yahoo-query';
import { useQueryClient } from '@tanstack/react-query';
import { useRouter } from '@tanstack/react-router';
import { useCallback, useEffect, useRef, useState } from 'react';

const YAHOO_CLAIM_KEY = 'dd.yahooClaim';
const YAHOO_UNAVAILABLE_MESSAGE = 'Yahoo connection is unavailable. Try again in a moment.';

const SESSION_KEY = 'dd.yahooSession';
const EXPIRED_MESSAGE = 'Your Yahoo session expired. Connect again to load your leagues.';
const RECONNECT_MESSAGE = 'Reconnect Yahoo to load your leagues.';
const HANDOFF_MESSAGE = 'This Yahoo connection has expired or started in another tab. Connect again to continue.';
const MAX_TIMEOUT_MS = 2_147_483_647;

type BrowserSession = { bearer: string; expiresAt: number };

/** A legacy bearer has no known deadline and needs to be replaced by a fresh connection. */
function parseStoredSession(raw: string): BrowserSession | null {
    try {
        const record: unknown = JSON.parse(raw);
        if (!record || typeof record !== 'object' || !('bearer' in record) || !('expiresAt' in record)) return null;

        const { bearer, expiresAt } = record;
        if (typeof bearer !== 'string' || !bearer || typeof expiresAt !== 'number' || !Number.isFinite(expiresAt)) {
            return null;
        }

        return { bearer, expiresAt };
    } catch {
        return null;
    }
}

function returnMessage(error: string | null) {
    if (error === 'denied') return 'Yahoo access was declined. You can connect again when you’re ready.';
    if (error === 'expired') return HANDOFF_MESSAGE;
    return YAHOO_UNAVAILABLE_MESSAGE;
}

function base64url(bytes: Uint8Array) {
    return btoa(String.fromCharCode(...bytes))
        .replaceAll('+', '-')
        .replaceAll('/', '_')
        .replace(/=+$/, '');
}

/** Own the private Yahoo session for this tab, from consent through expiry or sign-out. */
export function useYahooConnect(onSessionReset: () => void) {
    const router = useRouter();
    const queryClient = useQueryClient();
    const started = useRef(false);
    const launching = useRef(false);
    const [session, setSession] = useState<BrowserSession | null>(null);
    const [checking, setChecking] = useState(true);
    const [connecting, setConnecting] = useState(false);
    const [signingOut, setSigningOut] = useState(false);
    const [notice, setNotice] = useState('');

    const clearSession = useCallback(
        (message: string) => {
            try {
                sessionStorage.removeItem(SESSION_KEY);
                sessionStorage.removeItem(YAHOO_CLAIM_KEY);
            } catch {
                // Clear the in-memory workspace even if the browser blocks storage access.
            }

            setSession(null);
            onSessionReset();
            setNotice(message);
            queryClient.removeQueries({ queryKey: YAHOO_QUERIES });
        },
        [onSessionReset, queryClient]
    );
    const expireSession = useCallback(() => clearSession(EXPIRED_MESSAGE), [clearSession]);

    useEffect(() => {
        if (started.current) return;
        started.current = true;

        async function restoreSession() {
            let restored: BrowserSession | null = null;
            const returned = new URLSearchParams(window.location.hash.slice(1));
            const ticket = returned.get('yahooTicket');
            const error = returned.get('yahooError');
            const fromYahoo = returned.has('yahooTicket') || returned.has('yahooError');
            if (fromYahoo) {
                // Remove the one-time handoff before making the exchange request.
                router.history.replace(`${window.location.pathname}${window.location.search}`);
                router.history.flush();
            }

            try {
                const claim = sessionStorage.getItem(YAHOO_CLAIM_KEY);
                sessionStorage.removeItem(YAHOO_CLAIM_KEY);

                const raw = sessionStorage.getItem(SESSION_KEY);
                if (raw !== null) {
                    restored = parseStoredSession(raw);
                    if (!restored) clearSession(RECONNECT_MESSAGE);
                    else if (restored.expiresAt <= Date.now()) {
                        restored = null;
                        expireSession();
                    }
                }

                if (!fromYahoo) return;

                if (error) {
                    setNotice(returnMessage(error));
                    return;
                }
                if (!ticket || !claim) {
                    setNotice(HANDOFF_MESSAGE);
                    return;
                }

                const { bearer, expiresAt } = await exchangeYahooTicket(ticket, claim);
                const deadline = Date.parse(expiresAt);
                if (!bearer || !Number.isFinite(deadline)) throw new Error('Invalid Yahoo session response');

                const nextSession = { bearer, expiresAt: deadline };
                sessionStorage.setItem(SESSION_KEY, JSON.stringify(nextSession));
                onSessionReset();
                queryClient.removeQueries({ queryKey: YAHOO_QUERIES });
                restored = nextSession;
                setNotice('');
            } catch (failure) {
                setNotice(isYahooSessionExpired(failure) ? HANDOFF_MESSAGE : YAHOO_UNAVAILABLE_MESSAGE);
            } finally {
                const restoredSessionExpired = restored !== null && restored.expiresAt <= Date.now();
                if (restoredSessionExpired) expireSession();
                else setSession(restored);

                setChecking(false);

                if (!fromYahoo && (!restored || restoredSessionExpired)) warmApi();
            }
        }

        void restoreSession();
    }, [clearSession, expireSession, onSessionReset, queryClient, router]);

    useEffect(() => {
        if (!session) return;

        const { expiresAt } = session;
        let timer: number | undefined;

        // Suspended tabs can miss their timer. Recheck the actual deadline when the page becomes active again.
        function checkExpiry() {
            window.clearTimeout(timer);
            const remaining = expiresAt - Date.now();
            if (remaining <= 0) {
                expireSession();
                return;
            }

            timer = window.setTimeout(checkExpiry, Math.min(remaining, MAX_TIMEOUT_MS));
        }

        checkExpiry();
        document.addEventListener('visibilitychange', checkExpiry);
        window.addEventListener('pageshow', checkExpiry);

        return () => {
            window.clearTimeout(timer);
            document.removeEventListener('visibilitychange', checkExpiry);
            window.removeEventListener('pageshow', checkExpiry);
        };
    }, [expireSession, session]);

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
        setNotice('');

        try {
            // Keep the raw claim in the opener's tab and send only its digest on navigation.
            const claim = base64url(crypto.getRandomValues(new Uint8Array(32)));
            const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(claim));
            sessionStorage.setItem(YAHOO_CLAIM_KEY, claim);
            window.location.assign(yahooStartUrl(base64url(new Uint8Array(digest))));
        } catch {
            launching.current = false;
            setConnecting(false);
            setNotice(YAHOO_UNAVAILABLE_MESSAGE);
        }
    }

    async function signOut() {
        if (!session) return;
        setNotice('');
        setSigningOut(true);

        try {
            await deleteYahooSession(session.bearer);
            clearSession('Signed out of Draft Duck’s Yahoo connection.');
        } catch {
            if (session.expiresAt <= Date.now()) expireSession();
            else setNotice('Couldn’t sign out. Try signing out again.');
        } finally {
            setSigningOut(false);
        }
    }

    return {
        bearer: session?.bearer ?? null,
        checking,
        connecting,
        signingOut,
        notice,
        connect,
        expireSession,
        signOut
    };
}
