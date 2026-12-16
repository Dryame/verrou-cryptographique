CREATE TABLE IF NOT EXISTS registry_nonces (
    nonce VARCHAR(64) PRIMARY KEY,
    scope VARCHAR(32) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    expires_at TIMESTAMPTZ NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_registry_nonces_expires_at ON registry_nonces (expires_at);
