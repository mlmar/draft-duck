import { createClient } from '@supabase/supabase-js';

export type YahooAttempt = {
    id: string;
    claimHash: string;
    stateHash: string;
    cookieHash: string;
    verifierCiphertext: string;
    expiresAt: string;
};

export type YahooSession = {
    id: string;
    tokenCiphertext: string;
    expiresAt: string;
};

export type CallbackCompletion = { ticketHash: string; tokenCiphertext: string };
export type RefreshCompletion = { tokenCiphertext?: string; expire?: boolean };

export interface YahooTokenStore {
    pruneExpired(): Promise<void>;
    createAttempt(attempt: YahooAttempt): Promise<void>;
    claimCallback(
        stateHash: string,
        cookieHash: string
    ): Promise<Pick<YahooAttempt, 'id' | 'verifierCiphertext'> | null>;
    finishCallback(id: string, completion?: CallbackCompletion): Promise<boolean>;
    redeemTicket(ticketHash: string, claimHash: string, bearerHash: string): Promise<string | null>;
    findSession(bearerHash: string): Promise<YahooSession | null>;
    acquireRefresh(bearerHash: string, expectedCiphertext: string, leaseId: string): Promise<boolean>;
    finishRefresh(bearerHash: string, leaseId: string, completion: RefreshCompletion): Promise<boolean>;
    signOut(bearerHash: string): Promise<void>;
}

export function createYahooTokenStore(url: string, key: string): YahooTokenStore {
    const db = createClient(url, key, {
        auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
        global: { fetch: (input, init) => fetch(input, { ...init, signal: AbortSignal.timeout(5_000) }) }
    }).schema('draft_duck');

    return {
        async pruneExpired() {
            unwrap(await db.rpc('prune_expired_yahoo_auth'));
        },
        async createAttempt(attempt) {
            unwrap(
                await db.from('yahoo_oauth_attempts').insert({
                    id: attempt.id,
                    claim_hash: attempt.claimHash,
                    state_hash: attempt.stateHash,
                    cookie_hash: attempt.cookieHash,
                    pkce_verifier_ciphertext: attempt.verifierCiphertext,
                    expires_at: attempt.expiresAt,
                    status: 'pending'
                })
            );
        },
        async claimCallback(stateHash, cookieHash) {
            const row = unwrap(
                await db
                    .rpc('claim_yahoo_callback', { p_state_hash: stateHash, p_cookie_hash: cookieHash })
                    .maybeSingle<{ id: string; pkce_verifier_ciphertext: string }>()
            );
            return row && { id: row.id, verifierCiphertext: row.pkce_verifier_ciphertext };
        },
        async finishCallback(id, completion) {
            return unwrap(
                await db.rpc('finish_yahoo_callback', {
                    p_id: id,
                    p_ticket_hash: completion?.ticketHash ?? null,
                    p_token_ciphertext: completion?.tokenCiphertext ?? null
                })
            );
        },
        async redeemTicket(ticketHash, claimHash, bearerHash) {
            return unwrap(
                await db.rpc('redeem_yahoo_ticket', {
                    p_ticket_hash: ticketHash,
                    p_claim_hash: claimHash,
                    p_bearer_hash: bearerHash
                })
            );
        },
        async findSession(bearerHash) {
            const row = unwrap(
                await db
                    .from('yahoo_sessions')
                    .select('id, token_ciphertext, expires_at')
                    .eq('bearer_hash', bearerHash)
                    .gt('expires_at', new Date().toISOString())
                    .maybeSingle<{ id: string; token_ciphertext: string; expires_at: string }>()
            );
            return row && { id: row.id, tokenCiphertext: row.token_ciphertext, expiresAt: row.expires_at };
        },
        async acquireRefresh(bearerHash, expectedCiphertext, leaseId) {
            return unwrap(
                await db.rpc('acquire_yahoo_refresh', {
                    p_bearer_hash: bearerHash,
                    p_expected_ciphertext: expectedCiphertext,
                    p_lease_id: leaseId
                })
            );
        },
        async finishRefresh(bearerHash, leaseId, completion) {
            return unwrap(
                await db.rpc('finish_yahoo_refresh', {
                    p_bearer_hash: bearerHash,
                    p_lease_id: leaseId,
                    p_token_ciphertext: completion.tokenCiphertext ?? null,
                    p_expire: completion.expire ?? false
                })
            );
        },
        async signOut(bearerHash) {
            unwrap(await db.rpc('sign_out_yahoo_session', { p_bearer_hash: bearerHash }));
        }
    };
}

function unwrap<T>(result: { data: T; error: unknown }): T {
    // Storage errors can carry request or record details from PostgREST.
    if (result.error) throw new Error('Yahoo session storage unavailable');
    return result.data;
}
