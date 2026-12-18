import type { CallbackCompletion, YahooAttempt, YahooSession, YahooTokenStore } from '../src/yahoo/auth/token-store.ts';

type AttemptRecord = YahooAttempt & {
    status: 'pending' | 'consuming' | 'complete' | 'claimed' | 'failed';
    ticketHash?: string;
};
type SessionRecord = YahooSession & { bearerHash?: string; lease?: { id: string; expiresAt: number } };

/** Store for injection and the loopback browser stub. SQL behavior is checked against isolated PostgreSQL. */
export class YahooTestStore implements YahooTokenStore {
    readonly attempts = new Map<string, AttemptRecord>();
    readonly sessions = new Map<string, SessionRecord>();
    private clockOffset = 0;

    advance(ms: number) {
        this.clockOffset += ms;
    }

    private get now() {
        return Date.now() + this.clockOffset;
    }

    private sessionByBearer(bearerHash: string) {
        return [...this.sessions.values()].find((session) => session.bearerHash === bearerHash);
    }

    async pruneExpired() {
        for (const [id, attempt] of this.attempts) {
            if (attempt.status !== 'failed' && Date.parse(attempt.expiresAt) > this.now) continue;

            const session = this.sessions.get(id);
            if (attempt.status === 'claimed' && session && Date.parse(session.expiresAt) > this.now) continue;

            this.attempts.delete(id);
            this.sessions.delete(id);
        }
    }

    async createAttempt(attempt: YahooAttempt) {
        this.attempts.set(attempt.id, { ...attempt, status: 'pending' });
    }

    async claimCallback(stateHash: string, cookieHash: string) {
        const attempt = [...this.attempts.values()].find((entry) => entry.stateHash === stateHash);
        if (
            !attempt ||
            attempt.cookieHash !== cookieHash ||
            attempt.status !== 'pending' ||
            Date.parse(attempt.expiresAt) <= this.now
        ) {
            return null;
        }

        attempt.status = 'consuming';
        return { id: attempt.id, verifierCiphertext: attempt.verifierCiphertext };
    }

    async finishCallback(id: string, completion?: CallbackCompletion) {
        const attempt = this.attempts.get(id);
        if (!attempt || attempt.status !== 'consuming' || Date.parse(attempt.expiresAt) <= this.now) return false;

        attempt.verifierCiphertext = '';
        attempt.status = completion ? 'complete' : 'failed';
        attempt.ticketHash = completion?.ticketHash;
        attempt.expiresAt = new Date(this.now + 120_000).toISOString();

        if (completion) {
            this.sessions.set(id, {
                id,
                tokenCiphertext: completion.tokenCiphertext,
                expiresAt: new Date(this.now + 86_400_000).toISOString()
            });
        }
        return true;
    }

    async redeemTicket(ticketHash: string, claimHash: string, bearerHash: string) {
        const attempt = [...this.attempts.values()].find((entry) => entry.ticketHash === ticketHash);
        if (
            !attempt ||
            attempt.claimHash !== claimHash ||
            attempt.status !== 'complete' ||
            Date.parse(attempt.expiresAt) <= this.now
        ) {
            return null;
        }

        const session = this.sessions.get(attempt.id);
        if (!session || session.bearerHash || Date.parse(session.expiresAt) <= this.now) return null;

        attempt.status = 'claimed';
        attempt.ticketHash = undefined;
        session.bearerHash = bearerHash;
        return session.expiresAt;
    }

    async findSession(bearerHash: string) {
        const session = this.sessionByBearer(bearerHash);
        if (!session || Date.parse(session.expiresAt) <= this.now) return null;
        return { ...session };
    }

    async acquireRefresh(bearerHash: string, expectedCiphertext: string, leaseId: string) {
        const session = this.sessionByBearer(bearerHash);
        if (!session || session.tokenCiphertext !== expectedCiphertext || Date.parse(session.expiresAt) <= this.now)
            return false;
        if (session.lease && session.lease.expiresAt > this.now) return false;

        session.lease = { id: leaseId, expiresAt: this.now + 30_000 };
        return true;
    }

    async finishRefresh(
        bearerHash: string,
        leaseId: string,
        { tokenCiphertext, expire }: { tokenCiphertext?: string; expire?: boolean }
    ) {
        const session = this.sessionByBearer(bearerHash);
        if (
            !session?.lease ||
            session.lease.id !== leaseId ||
            session.lease.expiresAt <= this.now ||
            Date.parse(session.expiresAt) <= this.now
        ) {
            return false;
        }

        if (tokenCiphertext) session.tokenCiphertext = tokenCiphertext;
        if (expire) session.expiresAt = new Date(this.now).toISOString();
        session.lease = undefined;
        return true;
    }

    async signOut(bearerHash: string) {
        const session = this.sessionByBearer(bearerHash);
        if (!session) return;

        this.attempts.delete(session.id);
        this.sessions.delete(session.id);
    }
}
