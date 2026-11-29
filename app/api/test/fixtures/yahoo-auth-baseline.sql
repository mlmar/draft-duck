CREATE SCHEMA draft_duck;

CREATE TABLE draft_duck.yahoo_oauth_attempts (
    id uuid PRIMARY KEY,
    claim_hash text NOT NULL,
    state_hash text,
    cookie_hash text,
    status text NOT NULL CHECK (status IN ('pending', 'consuming', 'complete', 'failed', 'claimed', 'expired')),
    expires_at timestamptz NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    claimed_at timestamptz
);

CREATE TABLE draft_duck.yahoo_sessions (
    id uuid PRIMARY KEY REFERENCES draft_duck.yahoo_oauth_attempts (id) ON DELETE CASCADE,
    bearer_hash text UNIQUE,
    token_ciphertext text NOT NULL,
    expires_at timestamptz NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now()
);
