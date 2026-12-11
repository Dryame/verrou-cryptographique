CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- Table 1 : Utilisateur (Profil)
CREATE TABLE IF NOT EXISTS utilisateur (
    id_utilisateur UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    prenom VARCHAR(50) NOT NULL,
    sel_derivation BYTEA NOT NULL,
    argon2_memoire INTEGER NOT NULL DEFAULT 65536,
    argon2_iterations INTEGER NOT NULL DEFAULT 3,
    date_creation TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Table 2 : Annuaire des clés publiques
CREATE TABLE IF NOT EXISTS cle_identite (
    id_cle UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    id_utilisateur UUID NOT NULL REFERENCES utilisateur(id_utilisateur) ON DELETE CASCADE,
    empreinte VARCHAR(64) UNIQUE NOT NULL,
    cle_pub_chiffrement BYTEA NOT NULL,
    cle_pub_signature BYTEA NOT NULL,
    cle_pub_revoquation BYTEA,
    statut VARCHAR(15) NOT NULL DEFAULT 'active' CHECK (statut IN ('active', 'revoquee')),
    date_creation TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT chk_taille_cle_chiffrement CHECK (octet_length(cle_pub_chiffrement) = 32),
    CONSTRAINT chk_taille_cle_signature CHECK (octet_length(cle_pub_signature) = 32),
    CONSTRAINT chk_taille_cle_revoquation CHECK (
        cle_pub_revoquation IS NULL OR octet_length(cle_pub_revoquation) = 32
    )
);

ALTER TABLE cle_identite ADD COLUMN IF NOT EXISTS cle_pub_revoquation BYTEA;

CREATE UNIQUE INDEX IF NOT EXISTS idx_annuaire_empreinte ON cle_identite (empreinte);
CREATE UNIQUE INDEX IF NOT EXISTS idx_cle_active_unique ON cle_identite (id_utilisateur) WHERE (statut = 'active');

CREATE TABLE IF NOT EXISTS registry_nonces (
    nonce VARCHAR(64) PRIMARY KEY,
    scope VARCHAR(32) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    expires_at TIMESTAMPTZ NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_registry_nonces_expires_at ON registry_nonces (expires_at);

-- Tables Phase 4 : Sauvegarde chiffrée distante et ancrage d'état du coffre (H-7)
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