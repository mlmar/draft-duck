BEGIN;

ALTER TABLE draft_duck.yahoo_oauth_attempts
    ADD COLUMN pkce_verifier_ciphertext text,
    ADD COLUMN return_ticket_hash text;

ALTER TABLE draft_duck.yahoo_sessions
    ADD COLUMN refresh_lease_id uuid,
    ADD COLUMN refresh_lease_expires_at timestamptz;

CREATE UNIQUE INDEX yahoo_oauth_attempts_state_idx
    ON draft_duck.yahoo_oauth_attempts (state_hash) WHERE state_hash IS NOT NULL;

CREATE UNIQUE INDEX yahoo_oauth_attempts_return_ticket_idx
    ON draft_duck.yahoo_oauth_attempts (return_ticket_hash) WHERE return_ticket_hash IS NOT NULL;

CREATE FUNCTION draft_duck.claim_yahoo_callback(p_state_hash text, p_cookie_hash text)
RETURNS TABLE (id uuid, pkce_verifier_ciphertext text)
LANGUAGE sql
SET search_path = ''
AS $$
    UPDATE draft_duck.yahoo_oauth_attempts AS attempt
    SET status = 'consuming', state_hash = NULL, cookie_hash = NULL
    WHERE attempt.state_hash = p_state_hash
      AND attempt.cookie_hash = p_cookie_hash
      AND attempt.status = 'pending'
      AND attempt.expires_at > clock_timestamp()
      AND attempt.pkce_verifier_ciphertext IS NOT NULL
    RETURNING attempt.id, attempt.pkce_verifier_ciphertext;
$$;

CREATE FUNCTION draft_duck.finish_yahoo_callback(p_id uuid, p_ticket_hash text, p_token_ciphertext text)
RETURNS boolean
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
    IF (p_ticket_hash IS NULL) <> (p_token_ciphertext IS NULL) THEN
        RAISE EXCEPTION 'Callback completion requires both ticket and credentials';
    END IF;

    UPDATE draft_duck.yahoo_oauth_attempts
    SET status = CASE WHEN p_ticket_hash IS NULL THEN 'failed' ELSE 'complete' END,
        pkce_verifier_ciphertext = NULL,
        return_ticket_hash = p_ticket_hash,
        expires_at = clock_timestamp() + interval '2 minutes'
    WHERE id = p_id AND status = 'consuming' AND expires_at > clock_timestamp();

    IF NOT FOUND THEN
        RETURN false;
    END IF;

    IF p_ticket_hash IS NOT NULL THEN
        INSERT INTO draft_duck.yahoo_sessions (id, token_ciphertext, expires_at)
        VALUES (p_id, p_token_ciphertext, clock_timestamp() + interval '24 hours');
    END IF;

    RETURN true;
END;
$$;

CREATE FUNCTION draft_duck.redeem_yahoo_ticket(p_ticket_hash text, p_claim_hash text, p_bearer_hash text)
RETURNS timestamptz
LANGUAGE sql
SET search_path = ''
AS $$
    WITH claimed AS (
        UPDATE draft_duck.yahoo_oauth_attempts AS attempt
        SET status = 'claimed', return_ticket_hash = NULL, claimed_at = clock_timestamp()
        WHERE attempt.return_ticket_hash = p_ticket_hash
          AND attempt.claim_hash = p_claim_hash
          AND attempt.status = 'complete'
          AND attempt.expires_at > clock_timestamp()
          AND EXISTS (
              SELECT 1 FROM draft_duck.yahoo_sessions AS session
              WHERE session.id = attempt.id AND session.bearer_hash IS NULL AND session.expires_at > clock_timestamp()
          )
        RETURNING attempt.id
    )
    UPDATE draft_duck.yahoo_sessions AS session
    SET bearer_hash = p_bearer_hash
    FROM claimed
    WHERE session.id = claimed.id
    RETURNING session.expires_at;
$$;

CREATE FUNCTION draft_duck.acquire_yahoo_refresh(p_bearer_hash text, p_expected_ciphertext text, p_lease_id uuid)
RETURNS boolean
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
    UPDATE draft_duck.yahoo_sessions
    SET refresh_lease_id = p_lease_id, refresh_lease_expires_at = clock_timestamp() + interval '30 seconds'
    WHERE bearer_hash = p_bearer_hash
      AND token_ciphertext = p_expected_ciphertext
      AND expires_at > clock_timestamp()
      AND (refresh_lease_expires_at IS NULL OR refresh_lease_expires_at <= clock_timestamp());

    RETURN FOUND;
END;
$$;

CREATE FUNCTION draft_duck.finish_yahoo_refresh(
    p_bearer_hash text, p_lease_id uuid, p_token_ciphertext text, p_expire boolean
)
RETURNS boolean
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
    -- A stale worker can neither replace credentials nor expire a newer grant.
    UPDATE draft_duck.yahoo_sessions
    SET token_ciphertext = coalesce(p_token_ciphertext, token_ciphertext),
        expires_at = CASE WHEN p_expire THEN clock_timestamp() ELSE expires_at END,
        refresh_lease_id = NULL,
        refresh_lease_expires_at = NULL
    WHERE bearer_hash = p_bearer_hash
      AND refresh_lease_id = p_lease_id
      AND refresh_lease_expires_at > clock_timestamp()
      AND expires_at > clock_timestamp();

    RETURN FOUND;
END;
$$;

CREATE FUNCTION draft_duck.sign_out_yahoo_session(p_bearer_hash text)
RETURNS void
LANGUAGE sql
SET search_path = ''
AS $$
    DELETE FROM draft_duck.yahoo_oauth_attempts AS attempt
    USING draft_duck.yahoo_sessions AS session
    WHERE session.bearer_hash = p_bearer_hash AND session.id = attempt.id;
$$;

CREATE FUNCTION draft_duck.prune_expired_yahoo_auth()
RETURNS void
LANGUAGE sql
SET search_path = ''
AS $$
    -- A redeemed attempt must remain until its linked session expires.
    WITH expired AS (
        SELECT attempt.id
        FROM draft_duck.yahoo_oauth_attempts AS attempt
        WHERE (attempt.status = 'failed' OR attempt.expires_at <= clock_timestamp())
          AND (
              attempt.status <> 'claimed'
              OR NOT EXISTS (
                  SELECT 1 FROM draft_duck.yahoo_sessions AS session
                  WHERE session.id = attempt.id AND session.expires_at > clock_timestamp()
              )
          )
        ORDER BY attempt.expires_at
        LIMIT 100
        FOR UPDATE OF attempt SKIP LOCKED
    )
    DELETE FROM draft_duck.yahoo_oauth_attempts AS attempt
    USING expired
    WHERE attempt.id = expired.id;
$$;

ALTER TABLE draft_duck.yahoo_oauth_attempts ENABLE ROW LEVEL SECURITY;
ALTER TABLE draft_duck.yahoo_sessions ENABLE ROW LEVEL SECURITY;

GRANT USAGE ON SCHEMA draft_duck TO service_role;
REVOKE ALL ON draft_duck.yahoo_oauth_attempts, draft_duck.yahoo_sessions FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON draft_duck.yahoo_oauth_attempts TO service_role;
GRANT SELECT, INSERT, UPDATE ON draft_duck.yahoo_sessions TO service_role;

REVOKE ALL ON FUNCTION
    draft_duck.claim_yahoo_callback(text, text),
    draft_duck.finish_yahoo_callback(uuid, text, text),
    draft_duck.redeem_yahoo_ticket(text, text, text),
    draft_duck.acquire_yahoo_refresh(text, text, uuid),
    draft_duck.finish_yahoo_refresh(text, uuid, text, boolean),
    draft_duck.sign_out_yahoo_session(text),
    draft_duck.prune_expired_yahoo_auth()
FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION
    draft_duck.claim_yahoo_callback(text, text),
    draft_duck.finish_yahoo_callback(uuid, text, text),
    draft_duck.redeem_yahoo_ticket(text, text, text),
    draft_duck.acquire_yahoo_refresh(text, text, uuid),
    draft_duck.finish_yahoo_refresh(text, uuid, text, boolean),
    draft_duck.sign_out_yahoo_session(text),
    draft_duck.prune_expired_yahoo_auth()
TO service_role;

COMMIT;
