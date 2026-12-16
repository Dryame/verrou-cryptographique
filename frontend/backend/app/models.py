import datetime
import uuid

from sqlalchemy import BigInteger, Column, DateTime, ForeignKey, Integer, LargeBinary, String, Text
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import declarative_base, relationship

Base = declarative_base()


class Utilisateur(Base):
    __tablename__ = "utilisateur"

    id_utilisateur = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    prenom = Column(String(50), nullable=False)
    sel_derivation = Column(LargeBinary, nullable=False)
    argon2_memoire = Column(Integer, nullable=False, default=65536)
    argon2_iterations = Column(Integer, nullable=False, default=3)
    date_creation = Column(DateTime(timezone=True), default=datetime.datetime.utcnow)

    cles = relationship(
        "CleIdentite", back_populates="utilisateur", cascade="all, delete-orphan"
    )


class CleIdentite(Base):
    __tablename__ = "cle_identite"

    id_cle = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    id_utilisateur = Column(
        UUID(as_uuid=True),
        ForeignKey("utilisateur.id_utilisateur", ondelete="CASCADE"),
        nullable=False,
    )
    empreinte = Column(String(64), unique=True, nullable=False)
    cle_pub_chiffrement = Column(LargeBinary(32), nullable=False)
    cle_pub_signature = Column(LargeBinary(32), nullable=False)
    cle_pub_revoquation = Column(LargeBinary(32), nullable=True)
    statut = Column(String(15), nullable=False, default="active")
    date_creation = Column(DateTime(timezone=True), default=datetime.datetime.utcnow)

    utilisateur = relationship("Utilisateur", back_populates="cles")


class RegistryNonce(Base):
    __tablename__ = "registry_nonces"

    nonce = Column(String(64), primary_key=True)
    scope = Column(String(32), nullable=False)
    created_at = Column(DateTime(timezone=True), nullable=False, default=datetime.datetime.utcnow)
    expires_at = Column(DateTime(timezone=True), nullable=False)


class BackupManifest(Base):
    __tablename__ = "backup_manifests"

    backup_id = Column(String(64), primary_key=True)
    empreinte = Column(String(64), nullable=False)
    bk_sign_pub = Column(LargeBinary(32), nullable=False)
    seq = Column(BigInteger, nullable=False, default=0)
    manifest_json = Column(Text, nullable=False)
    signature_hex = Column(String(128), nullable=False)
    total_bytes = Column(BigInteger, nullable=False, default=0)
    quota_bytes = Column(BigInteger, nullable=False, default=52428800)
    updated_at = Column(DateTime(timezone=True), nullable=False, default=datetime.datetime.utcnow)


class BackupBlob(Base):
    __tablename__ = "backup_blobs"

    backup_id = Column(String(64), primary_key=True)
    blob_id = Column(String(64), primary_key=True)
    size_bytes = Column(Integer, nullable=False)
    sha256_hex = Column(String(64), nullable=False)
    ciphertext_bytes = Column(LargeBinary, nullable=False)
    created_at = Column(DateTime(timezone=True), nullable=False, default=datetime.datetime.utcnow)


class ManifestAnchor(Base):
    __tablename__ = "manifest_anchors"

    empreinte = Column(String(64), primary_key=True)
    anchor_sign_pub = Column(LargeBinary(32), nullable=False)
    seq = Column(BigInteger, nullable=False, default=0)
    state_hash_hex = Column(String(64), nullable=False)
    signature_hex = Column(String(128), nullable=False)
    updated_at = Column(DateTime(timezone=True), nullable=False, default=datetime.datetime.utcnow)


