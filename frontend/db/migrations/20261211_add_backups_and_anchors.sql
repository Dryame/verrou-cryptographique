CREATE TABLE IF NOT EXISTS backup_manifests (
    backup_id VARCHAR(64) PRIMARY KEY,
    empreinte VARCHAR(64) NOT NULL,
    bk_sign_pub BYTEA NOT NULL,
    seq BIGINT NOT NULL DEFAULT 0,
    manifest_json TEXT NOT NULL,
    signature_hex VARCHAR(128) NOT NULL,
    total_bytes BIGINT NOT NULL DEFAULT 0,
    quota_bytes BIGINT NOT NULL DEFAULT 52428800,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT chk_bk_sign_pub_len CHECK (octet_length(bk_sign_pub) = 32),
    CONSTRAINT chk_backup_seq_nonneg CHECK (seq >= 0),
    CONSTRAINT chk_backup_quota_pos CHECK (quota_bytes > 0)
);

CREATE TABLE IF NOT EXISTS backup_blobs (
    backup_id VARCHAR(64) NOT NULL,
    blob_id VARCHAR(64) NOT NULL,
    size_bytes INTEGER NOT NULL,
    sha256_hex VARCHAR(64) NOT NULL,
    ciphertext_bytes BYTEA NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (backup_id, blob_id),
    CONSTRAINT chk_blob_size_pos CHECK (size_bytes >= 0 AND size_bytes <= 5242880)
);

CREATE TABLE IF NOT EXISTS manifest_anchors (
    empreinte VARCHAR(64) PRIMARY KEY,
    anchor_sign_pub BYTEA NOT NULL,
    seq BIGINT NOT NULL DEFAULT 0,
    state_hash_hex VARCHAR(64) NOT NULL,
    signature_hex VARCHAR(128) NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT chk_anchor_sign_pub_len CHECK (octet_length(anchor_sign_pub) = 32),
    CONSTRAINT chk_anchor_seq_nonneg CHECK (seq >= 0)
);
