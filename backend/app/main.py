import base64
import datetime
import hashlib
import hmac
import json
import os
import re
import time
from typing import Annotated

import nacl.signing
from fastapi import Depends, FastAPI, HTTPException, Path, Query, Request, Response
from nacl.exceptions import BadSignatureError
from sqlalchemy import delete, func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.database import get_db
from app.models import (
    BackupBlob,
    BackupManifest,
    CleIdentite,
    ManifestAnchor,
    RegistryNonce,
    Utilisateur,
)
from app.schemas import (
    BLOB_ID_PATTERN,
    BackupBlobPutRequest,
    BackupManifestPutRequest,
    ContactResponse,
    HEX_128_PATTERN,
    HEX_32_PATTERN,
    HEX_64_PATTERN,
    ManifestAnchorPutRequest,
    ProfilCreate,
    RevoquerIdentiteRequest,
)
from app.security import build_signed_json_response
from app.security_middleware import limiter, setup_security

_APP_ENV = os.getenv("APP_ENV", os.getenv("ENV", "production")).strip().lower()
_IS_DEVELOPMENT = _APP_ENV == "development"
_NONCE_WINDOW_SECONDS = 300  # ±5 minutes
_HEX_32_RE = re.compile(HEX_32_PATTERN)

app = FastAPI(
    docs_url="/docs" if _IS_DEVELOPMENT else None,
    redoc_url="/redoc" if _IS_DEVELOPMENT else None,
    openapi_url="/openapi.json" if _IS_DEVELOPMENT else None,
)
setup_security(app)

EmpreintePath = Annotated[str, Path(pattern=HEX_64_PATTERN)]
BackupIdPath = Annotated[str, Path(pattern=HEX_64_PATTERN)]
BlobIdPath = Annotated[str, Path(pattern=BLOB_ID_PATTERN)]
_MAX_BACKUP_BLOB_BYTES = 5 * 1024 * 1024
_DEFAULT_BACKUP_QUOTA_BYTES = 50 * 1024 * 1024
_HEX_128_RE = re.compile(HEX_128_PATTERN)


async def _validate_timestamp_and_consume_nonce(
    db: AsyncSession, nonce: str, ts: int, scope: str
) -> str:
    now_sec = int(time.time())
    if abs(now_sec - ts) > _NONCE_WINDOW_SECONDS:
        raise HTTPException(
            status_code=400,
            detail="Horodatage hors fenêtre autorisée (±5 minutes).",
        )

    normalized_nonce = nonce.lower()
    if not _HEX_32_RE.fullmatch(normalized_nonce):
        raise HTTPException(status_code=400, detail="Nonce invalide.")

    now_dt = datetime.datetime.now(datetime.timezone.utc)
    expires_dt = now_dt + datetime.timedelta(seconds=_NONCE_WINDOW_SECONDS * 2)

    await db.execute(delete(RegistryNonce).where(RegistryNonce.expires_at < now_dt))

    existing_nonce = (
        await db.execute(
            select(RegistryNonce).where(RegistryNonce.nonce == normalized_nonce)
        )
    ).scalar_one_or_none()
    if existing_nonce:
        raise HTTPException(
            status_code=409,
            detail="Nonce déjà utilisé (rejeu de requête détecté).",
        )

    db.add(
        RegistryNonce(
            nonce=normalized_nonce,
            scope=scope,
            created_at=now_dt,
            expires_at=expires_dt,
        )
    )
    return normalized_nonce


@app.get("/health")
async def verifier_sante():
    return {"status": "ok"}


@app.post("/api/v1/profils", response_model=ContactResponse)
@limiter.limit("5/minute")
async def creer_profil(
    request: Request, payload: ProfilCreate, db: AsyncSession = Depends(get_db)
):
    try:
        cle_sig_bytes = bytes.fromhex(payload.cle_pub_signature_hex)
        cle_chiff_bytes = bytes.fromhex(payload.cle_pub_chiffrement_hex)
        cle_revocation_bytes = bytes.fromhex(payload.cle_pub_revoquation_hex)
        signature_inscription = bytes.fromhex(payload.signature_enregistrement_hex)
    except ValueError as e:
        raise HTTPException(
            status_code=400, detail=f"Format hexadecimal invalide: {e!s}"
        )

    empreinte = payload.empreinte.lower()
    empreinte_calculee = hashlib.blake2b(
        cle_chiff_bytes + cle_sig_bytes, digest_size=32
    ).hexdigest()

    if not hmac.compare_digest(empreinte_calculee, empreinte):
        raise HTTPException(
            status_code=400, detail="L'empreinte ne correspond pas aux cles publiques."
        )

    normalized_nonce = await _validate_timestamp_and_consume_nonce(
        db, payload.nonce, payload.ts, scope="register"
    )

    prenom_hex = payload.prenom.encode("utf-8").hex()
    message_inscription = (
        f"VERROU-REGISTER-V2\n{empreinte}\n{prenom_hex}\n"
        f"{cle_chiff_bytes.hex()}\n{cle_sig_bytes.hex()}\n"
        f"{cle_revocation_bytes.hex()}\n{normalized_nonce}\n{payload.ts}"
    ).encode("utf-8")

    try:
        verify_key = nacl.signing.VerifyKey(cle_sig_bytes)
        verify_key.verify(message_inscription, signature_inscription)
    except BadSignatureError:
        raise HTTPException(
            status_code=401,
            detail="La preuve de possession de la cle de signature est invalide.",
        )

    resultat_existant = await db.execute(
        select(CleIdentite)
        .options(selectinload(CleIdentite.utilisateur))
        .where(CleIdentite.empreinte == empreinte)
    )
    cle_existante = resultat_existant.scalar_one_or_none()
    now_sec = int(time.time())

    if cle_existante:
        if cle_existante.statut == "revoquee":
            raise HTTPException(
                status_code=403,
                detail="Cette empreinte est révoquée définitivement et ne peut pas être réenregistrée.",
            )
        if (
            cle_existante.cle_pub_chiffrement != cle_chiff_bytes
            or cle_existante.cle_pub_signature != cle_sig_bytes
        ):
            raise HTTPException(
                status_code=409,
                detail="Cette empreinte est deja associee a d'autres cles.",
            )

        await db.commit()
        return build_signed_json_response(
            request,
            200,
            {
                "prenom": cle_existante.utilisateur.prenom,
                "empreinte": cle_existante.empreinte,
                "cle_pub_chiffrement_hex": cle_existante.cle_pub_chiffrement.hex(),
                "cle_pub_signature_hex": cle_existante.cle_pub_signature.hex(),
                "statut": cle_existante.statut,
                "nonce": normalized_nonce,
                "server_ts": now_sec,
            },
        )

    nouvel_utilisateur = Utilisateur(
        prenom=payload.prenom,
        sel_derivation=b"\x00" * 16,
        argon2_memoire=65536,
        argon2_iterations=3,
    )
    db.add(nouvel_utilisateur)
    await db.flush()

    nouvelle_cle = CleIdentite(
        id_utilisateur=nouvel_utilisateur.id_utilisateur,
        empreinte=empreinte,
        cle_pub_chiffrement=cle_chiff_bytes,
        cle_pub_signature=cle_sig_bytes,
        cle_pub_revoquation=cle_revocation_bytes,
    )
    db.add(nouvelle_cle)
    try:
        await db.commit()
    except IntegrityError:
        await db.rollback()
        raise HTTPException(
            status_code=409,
            detail="Conflit d'enregistrement ou nonce déjà utilisé.",
        )

    return build_signed_json_response(
        request,
        200,
        {
            "prenom": nouvel_utilisateur.prenom,
            "empreinte": nouvelle_cle.empreinte,
            "cle_pub_chiffrement_hex": cle_chiff_bytes.hex(),
            "cle_pub_signature_hex": cle_sig_bytes.hex(),
            "statut": "active",
            "nonce": normalized_nonce,
            "server_ts": now_sec,
        },
    )


@app.get("/api/v1/annuaire/{empreinte}")
async def obtenir_profil(
    request: Request,
    empreinte: EmpreintePath,
    nonce: str = Query(..., min_length=32, max_length=32),
    db: AsyncSession = Depends(get_db),
) -> Response:
    normalized_nonce = nonce.lower()
    now_sec = int(time.time())
    if not _HEX_32_RE.fullmatch(normalized_nonce):
        return build_signed_json_response(
            request,
            400,
            {
                "detail": "Nonce de requête invalide (32 caractères hexadécimaux requis).",
                "nonce": normalized_nonce,
                "server_ts": now_sec,
            },
        )

    empreinte_normalisee = empreinte.lower()
    resultat = await db.execute(
        select(CleIdentite)
        .options(selectinload(CleIdentite.utilisateur))
        .where(CleIdentite.empreinte == empreinte_normalisee)
    )
    cle = resultat.scalar_one_or_none()
    if not cle:
        return build_signed_json_response(
            request,
            404,
            {
                "detail": "Profil introuvable.",
                "empreinte": empreinte_normalisee,
                "statut": "introuvable",
                "nonce": normalized_nonce,
                "server_ts": now_sec,
            },
        )

    return build_signed_json_response(
        request,
        200,
        {
            "prenom": cle.utilisateur.prenom,
            "empreinte": cle.empreinte,
            "cle_pub_chiffrement_hex": cle.cle_pub_chiffrement.hex(),
            "cle_pub_signature_hex": cle.cle_pub_signature.hex(),
            "statut": cle.statut,
            "nonce": normalized_nonce,
            "server_ts": now_sec,
        },
    )


@app.post("/api/v1/annuaire/{empreinte}/revoquer")
@limiter.limit("5/minute")
async def revoquer_identite(
    request: Request,
    empreinte: EmpreintePath,
    payload: RevoquerIdentiteRequest,
    db: AsyncSession = Depends(get_db),
) -> Response:
    empreinte_normalisee = empreinte.lower()
    normalized_nonce = await _validate_timestamp_and_consume_nonce(
        db, payload.nonce, payload.ts, scope="revoke"
    )

    resultat = await db.execute(
        select(CleIdentite).where(CleIdentite.empreinte == empreinte_normalisee)
    )
    cle = resultat.scalar_one_or_none()

    if not cle:
        await db.rollback()
        return build_signed_json_response(
            request,
            404,
            {
                "detail": "Profil introuvable.",
                "empreinte": empreinte_normalisee,
                "statut": "introuvable",
                "nonce": normalized_nonce,
                "server_ts": int(time.time()),
            },
        )
    if cle.statut == "revoquee":
        await db.rollback()
        raise HTTPException(status_code=400, detail="Cette identité est déjà révoquée.")
    if not cle.cle_pub_revoquation:
        await db.rollback()
        raise HTTPException(
            status_code=400,
            detail="Cette identité ne possède pas de clé de révocation.",
        )

    message = (
        f"VERROU-REVOKE-V2\n{empreinte_normalisee}\n{normalized_nonce}\n{payload.ts}"
    ).encode("utf-8")
    signature = bytes.fromhex(payload.signature_hex)

    try:
        verify_key = nacl.signing.VerifyKey(cle.cle_pub_revoquation)
        verify_key.verify(message, signature)
    except BadSignatureError:
        await db.rollback()
        raise HTTPException(
            status_code=403, detail="Signature de révocation invalide."
        )
    except Exception:  # noqa: BLE001
        await db.rollback()
        raise HTTPException(
            status_code=500, detail="Erreur interne de verification."
        )

    cle.statut = "revoquee"
    await db.commit()
    return build_signed_json_response(
        request,
        200,
        {
            "message": "Identité révoquée avec succès.",
            "empreinte": empreinte_normalisee,
            "statut": "revoquee",
            "nonce": normalized_nonce,
            "server_ts": int(time.time()),
        },
    )


def _verify_ed25519_or_403(
    pub_bytes: bytes, message_bytes: bytes, signature_hex: str, error_detail: str
) -> None:
    try:
        verify_key = nacl.signing.VerifyKey(pub_bytes)
        verify_key.verify(message_bytes, bytes.fromhex(signature_hex))
    except (BadSignatureError, ValueError):
        raise HTTPException(status_code=403, detail=error_detail)


@app.put("/api/v1/backups/{backup_id}/blobs/{blob_id}")
@limiter.limit("30/minute")
async def put_backup_blob(
    request: Request,
    backup_id: BackupIdPath,
    blob_id: BlobIdPath,
    payload: BackupBlobPutRequest,
    db: AsyncSession = Depends(get_db),
) -> Response:
    norm_backup_id = backup_id.lower()
    bk_sign_pub = bytes.fromhex(payload.bk_sign_pub_hex)

    try:
        ciphertext_bytes = base64.b64decode(payload.ciphertext_b64, validate=True)
    except Exception:
        raise HTTPException(status_code=400, detail="Encodage base64 du bloc chiffré invalide.")

    if len(ciphertext_bytes) == 0 or len(ciphertext_bytes) > _MAX_BACKUP_BLOB_BYTES:
        raise HTTPException(
            status_code=413,
            detail="Taille du bloc chiffré hors limites (5 Mio maximum par bloc).",
        )
    if len(ciphertext_bytes) != payload.size_bytes:
        raise HTTPException(status_code=400, detail="Taille déclarée du bloc incohérente.")

    actual_sha256 = hashlib.sha256(ciphertext_bytes).hexdigest().lower()
    if not hmac.compare_digest(actual_sha256, payload.sha256_hex.lower()):
        raise HTTPException(status_code=400, detail="Empreinte SHA-256 du bloc incohérente.")

    normalized_nonce = await _validate_timestamp_and_consume_nonce(
        db, payload.nonce, payload.ts, scope="backup_blob_put"
    )

    msg = (
        f"VERROU-BACKUP-BLOB-PUT-V1\n{norm_backup_id}\n{blob_id}\n"
        f"{actual_sha256}\n{payload.size_bytes}\n{normalized_nonce}\n{payload.ts}"
    ).encode("utf-8")

    manifest = (
        await db.execute(
            select(BackupManifest).where(BackupManifest.backup_id == norm_backup_id)
        )
    ).scalar_one_or_none()
    if manifest and not hmac.compare_digest(bytes(manifest.bk_sign_pub), bk_sign_pub):
        await db.rollback()
        raise HTTPException(
            status_code=403,
            detail="Clé publique de sauvegarde non concordante avec le manifeste existant.",
        )

    try:
        _verify_ed25519_or_403(
            bk_sign_pub,
            msg,
            payload.signature_hex,
            "Signature Ed25519 de dépôt de bloc invalide.",
        )
    except HTTPException:
        await db.rollback()
        raise

    existing_blob = (
        await db.execute(
            select(BackupBlob).where(
                BackupBlob.backup_id == norm_backup_id,
                BackupBlob.blob_id == blob_id,
            )
        )
    ).scalar_one_or_none()

    current_total_bytes = (
        await db.execute(
            select(func.coalesce(func.sum(BackupBlob.size_bytes), 0)).where(
                BackupBlob.backup_id == norm_backup_id
            )
        )
    ).scalar_one()
    old_blob_size = existing_blob.size_bytes if existing_blob else 0
    quota_bytes = manifest.quota_bytes if manifest else _DEFAULT_BACKUP_QUOTA_BYTES
    projected_total = int(current_total_bytes) - int(old_blob_size) + len(ciphertext_bytes)
    if projected_total > quota_bytes:
        await db.rollback()
        raise HTTPException(
            status_code=413,
            detail="Quota de sauvegarde chiffrée dépassé (50 Mio maximum).",
        )

    now_dt = datetime.datetime.now(datetime.timezone.utc)
    if existing_blob:
        existing_blob.size_bytes = len(ciphertext_bytes)
        existing_blob.sha256_hex = actual_sha256
        existing_blob.ciphertext_bytes = ciphertext_bytes
        existing_blob.created_at = now_dt
    else:
        db.add(
            BackupBlob(
                backup_id=norm_backup_id,
                blob_id=blob_id,
                size_bytes=len(ciphertext_bytes),
                sha256_hex=actual_sha256,
                ciphertext_bytes=ciphertext_bytes,
                created_at=now_dt,
            )
        )

    await db.commit()
    return build_signed_json_response(
        request,
        200,
        {
            "backup_id": norm_backup_id,
            "blob_id": blob_id,
            "size_bytes": len(ciphertext_bytes),
            "sha256_hex": actual_sha256,
            "nonce": normalized_nonce,
            "server_ts": int(time.time()),
        },
    )


@app.get("/api/v1/backups/{backup_id}/blobs/{blob_id}")
@limiter.limit("60/minute")
async def get_backup_blob(
    request: Request,
    backup_id: BackupIdPath,
    blob_id: BlobIdPath,
    nonce: str = Query(..., min_length=32, max_length=32),
    ts: int = Query(..., gt=0),
    signature_hex: str = Query(..., min_length=128, max_length=128),
    db: AsyncSession = Depends(get_db),
) -> Response:
    norm_backup_id = backup_id.lower()
    if not _HEX_128_RE.fullmatch(signature_hex):
        raise HTTPException(status_code=400, detail="Signature hexadécimale invalide.")

    normalized_nonce = await _validate_timestamp_and_consume_nonce(
        db, nonce, ts, scope="backup_blob_get"
    )
    manifest = (
        await db.execute(
            select(BackupManifest).where(BackupManifest.backup_id == norm_backup_id)
        )
    ).scalar_one_or_none()
    if not manifest:
        await db.rollback()
        return build_signed_json_response(
            request,
            404,
            {
                "detail": "Sauvegarde introuvable.",
                "statut": "introuvable",
                "nonce": normalized_nonce,
                "server_ts": int(time.time()),
            },
        )

    msg = (
        f"VERROU-BACKUP-BLOB-GET-V1\n{norm_backup_id}\n{blob_id}\n{normalized_nonce}\n{ts}"
    ).encode("utf-8")
    try:
        _verify_ed25519_or_403(
            bytes(manifest.bk_sign_pub),
            msg,
            signature_hex,
            "Accès au bloc de sauvegarde refusé (signature invalide).",
        )
    except HTTPException:
        await db.rollback()
        raise

    blob = (
        await db.execute(
            select(BackupBlob).where(
                BackupBlob.backup_id == norm_backup_id,
                BackupBlob.blob_id == blob_id,
            )
        )
    ).scalar_one_or_none()
    if not blob:
        await db.rollback()
        return build_signed_json_response(
            request,
            404,
            {
                "detail": "Bloc introuvable.",
                "statut": "introuvable",
                "nonce": normalized_nonce,
                "server_ts": int(time.time()),
            },
        )

    await db.commit()
    return build_signed_json_response(
        request,
        200,
        {
            "backup_id": norm_backup_id,
            "blob_id": blob.blob_id,
            "size_bytes": blob.size_bytes,
            "sha256_hex": blob.sha256_hex,
            "ciphertext_b64": base64.b64encode(bytes(blob.ciphertext_bytes)).decode("ascii"),
            "nonce": normalized_nonce,
            "server_ts": int(time.time()),
        },
    )


@app.put("/api/v1/backups/{backup_id}/manifest")
@limiter.limit("10/minute")
async def put_backup_manifest(
    request: Request,
    backup_id: BackupIdPath,
    payload: BackupManifestPutRequest,
    db: AsyncSession = Depends(get_db),
) -> Response:
    norm_backup_id = backup_id.lower()
    norm_empreinte = payload.empreinte.lower()
    bk_sign_pub = bytes.fromhex(payload.bk_sign_pub_hex)

    try:
        json.loads(payload.manifest_json)
    except Exception:
        raise HTTPException(status_code=400, detail="Le manifeste de sauvegarde n’est pas un JSON valide.")

    normalized_nonce = await _validate_timestamp_and_consume_nonce(
        db, payload.nonce, payload.ts, scope="backup_manifest_put"
    )
    manifest_sha256 = hashlib.sha256(payload.manifest_json.encode("utf-8")).hexdigest().lower()
    msg = (
        f"VERROU-BACKUP-MANIFEST-V1\n{norm_backup_id}\n{norm_empreinte}\n"
        f"{payload.seq}\n{manifest_sha256}\n{normalized_nonce}\n{payload.ts}"
    ).encode("utf-8")

    existing = (
        await db.execute(
            select(BackupManifest).where(BackupManifest.backup_id == norm_backup_id)
        )
    ).scalar_one_or_none()

    if existing:
        if not hmac.compare_digest(bytes(existing.bk_sign_pub), bk_sign_pub):
            await db.rollback()
            raise HTTPException(
                status_code=403,
                detail="Clé publique de signature du manifeste refusée.",
            )
        if payload.seq <= existing.seq:
            await db.rollback()
            raise HTTPException(
                status_code=409,
                detail=f"Séquence de manifeste obsolète ou retour arrière détecté (seq={payload.seq} <= {existing.seq}).",
            )

    try:
        _verify_ed25519_or_403(
            bk_sign_pub,
            msg,
            payload.signature_hex,
            "Signature Ed25519 du manifeste de sauvegarde invalide.",
        )
    except HTTPException:
        await db.rollback()
        raise

    blob_ids_set = {bid for bid in payload.blob_ids if re.fullmatch(BLOB_ID_PATTERN, bid)}
    if blob_ids_set:
        existing_blobs = (
            await db.execute(
                select(BackupBlob.blob_id, BackupBlob.size_bytes).where(
                    BackupBlob.backup_id == norm_backup_id
                )
            )
        ).all()
        existing_map = {row[0]: int(row[1]) for row in existing_blobs}
        missing = [bid for bid in blob_ids_set if bid not in existing_map]
        if missing:
            await db.rollback()
            raise HTTPException(
                status_code=400,
                detail=f"Blocs référencés absents du serveur : {', '.join(missing[:5])}.",
            )
        total_bytes = sum(existing_map[bid] for bid in blob_ids_set)
        stale_ids = [bid for bid in existing_map if bid not in blob_ids_set]
        if stale_ids:
            await db.execute(
                delete(BackupBlob).where(
                    BackupBlob.backup_id == norm_backup_id,
                    BackupBlob.blob_id.in_(stale_ids),
                )
            )
    else:
        total_bytes = 0
        await db.execute(delete(BackupBlob).where(BackupBlob.backup_id == norm_backup_id))

    now_dt = datetime.datetime.now(datetime.timezone.utc)
    if existing:
        existing.empreinte = norm_empreinte
        existing.seq = payload.seq
        existing.manifest_json = payload.manifest_json
        existing.signature_hex = payload.signature_hex.lower()
        existing.total_bytes = total_bytes
        existing.updated_at = now_dt
    else:
        db.add(
            BackupManifest(
                backup_id=norm_backup_id,
                empreinte=norm_empreinte,
                bk_sign_pub=bk_sign_pub,
                seq=payload.seq,
                manifest_json=payload.manifest_json,
                signature_hex=payload.signature_hex.lower(),
                total_bytes=total_bytes,
                quota_bytes=_DEFAULT_BACKUP_QUOTA_BYTES,
                updated_at=now_dt,
            )
        )

    await db.commit()
    return build_signed_json_response(
        request,
        200,
        {
            "backup_id": norm_backup_id,
            "empreinte": norm_empreinte,
            "seq": payload.seq,
            "total_bytes": total_bytes,
            "quota_bytes": existing.quota_bytes if existing else _DEFAULT_BACKUP_QUOTA_BYTES,
            "nonce": normalized_nonce,
            "server_ts": int(time.time()),
        },
    )


@app.get("/api/v1/backups/{backup_id}/manifest")
@limiter.limit("10/minute")
async def get_backup_manifest(
    request: Request,
    backup_id: BackupIdPath,
    nonce: str = Query(..., min_length=32, max_length=32),
    ts: int = Query(..., gt=0),
    signature_hex: str = Query(..., min_length=128, max_length=128),
    db: AsyncSession = Depends(get_db),
) -> Response:
    norm_backup_id = backup_id.lower()
    if not _HEX_128_RE.fullmatch(signature_hex):
        raise HTTPException(status_code=400, detail="Signature hexadécimale invalide.")

    normalized_nonce = await _validate_timestamp_and_consume_nonce(
        db, nonce, ts, scope="backup_manifest_get"
    )
    manifest = (
        await db.execute(
            select(BackupManifest).where(BackupManifest.backup_id == norm_backup_id)
        )
    ).scalar_one_or_none()
    if not manifest:
        await db.rollback()
        return build_signed_json_response(
            request,
            404,
            {
                "detail": "Aucune sauvegarde chiffrée trouvée pour ce kit.",
                "statut": "introuvable",
                "nonce": normalized_nonce,
                "server_ts": int(time.time()),
            },
        )

    msg = (
        f"VERROU-BACKUP-MANIFEST-GET-V1\n{norm_backup_id}\n{normalized_nonce}\n{ts}"
    ).encode("utf-8")
    try:
        _verify_ed25519_or_403(
            bytes(manifest.bk_sign_pub),
            msg,
            signature_hex,
            "Accès au manifeste refusé (signature invalide).",
        )
    except HTTPException:
        await db.rollback()
        raise

    await db.commit()
    return build_signed_json_response(
        request,
        200,
        {
            "backup_id": manifest.backup_id,
            "empreinte": manifest.empreinte,
            "bk_sign_pub_hex": bytes(manifest.bk_sign_pub).hex(),
            "seq": manifest.seq,
            "manifest_json": manifest.manifest_json,
            "signature_hex": manifest.signature_hex,
            "total_bytes": manifest.total_bytes,
            "quota_bytes": manifest.quota_bytes,
            "updated_at": manifest.updated_at.isoformat() if manifest.updated_at else None,
            "nonce": normalized_nonce,
            "server_ts": int(time.time()),
        },
    )


@app.put("/api/v1/anchors/{empreinte}")
@limiter.limit("10/minute")
async def put_manifest_anchor(
    request: Request,
    empreinte: EmpreintePath,
    payload: ManifestAnchorPutRequest,
    db: AsyncSession = Depends(get_db),
) -> Response:
    norm_empreinte = empreinte.lower()
    anchor_pub = bytes.fromhex(payload.anchor_sign_pub_hex)
    normalized_nonce = await _validate_timestamp_and_consume_nonce(
        db, payload.nonce, payload.ts, scope="anchor_put"
    )

    identity = (
        await db.execute(
            select(CleIdentite).where(CleIdentite.empreinte == norm_empreinte)
        )
    ).scalar_one_or_none()
    if identity:
        if identity.statut == "revoquee":
            await db.rollback()
            raise HTTPException(
                status_code=403,
                detail="Identité révoquée : mise à jour de l’ancre refusée.",
            )
        if not hmac.compare_digest(bytes(identity.cle_pub_signature), anchor_pub):
            await db.rollback()
            raise HTTPException(
                status_code=403,
                detail="Clé publique de signature incohérente avec le registre.",
            )

    existing = (
        await db.execute(
            select(ManifestAnchor).where(ManifestAnchor.empreinte == norm_empreinte)
        )
    ).scalar_one_or_none()
    if existing:
        if not hmac.compare_digest(bytes(existing.anchor_sign_pub), anchor_pub):
            await db.rollback()
            raise HTTPException(
                status_code=403,
                detail="Clé publique d’ancrage incohérente avec l’état précédent.",
            )
        if not payload.reset and payload.seq <= existing.seq:
            await db.rollback()
            raise HTTPException(
                status_code=409,
                detail=f"Retour arrière d’état détecté sur l’ancre ({payload.seq} <= {existing.seq}).",
            )

    reset_flag = "reset" if payload.reset else "monotonic"
    msg = (
        f"VERROU-ANCHOR-V1\n{norm_empreinte}\n{payload.seq}\n"
        f"{payload.state_hash_hex.lower()}\n{reset_flag}\n{normalized_nonce}\n{payload.ts}"
    ).encode("utf-8")
    try:
        _verify_ed25519_or_403(
            anchor_pub,
            msg,
            payload.signature_hex,
            "Signature Ed25519 de l’ancre d’état invalide.",
        )
    except HTTPException:
        await db.rollback()
        raise

    now_dt = datetime.datetime.now(datetime.timezone.utc)
    if existing:
        existing.seq = payload.seq
        existing.state_hash_hex = payload.state_hash_hex.lower()
        existing.signature_hex = payload.signature_hex.lower()
        existing.updated_at = now_dt
    else:
        db.add(
            ManifestAnchor(
                empreinte=norm_empreinte,
                anchor_sign_pub=anchor_pub,
                seq=payload.seq,
                state_hash_hex=payload.state_hash_hex.lower(),
                signature_hex=payload.signature_hex.lower(),
                updated_at=now_dt,
            )
        )

    await db.commit()
    return build_signed_json_response(
        request,
        200,
        {
            "empreinte": norm_empreinte,
            "statut": "active",
            "seq": payload.seq,
            "state_hash_hex": payload.state_hash_hex.lower(),
            "nonce": normalized_nonce,
            "server_ts": int(time.time()),
        },
    )


@app.get("/api/v1/anchors/{empreinte}")
@limiter.limit("30/minute")
async def get_manifest_anchor(
    request: Request,
    empreinte: EmpreintePath,
    nonce: str = Query(..., min_length=32, max_length=32),
    db: AsyncSession = Depends(get_db),
) -> Response:
    normalized_nonce = nonce.lower()
    now_sec = int(time.time())
    if not _HEX_32_RE.fullmatch(normalized_nonce):
        return build_signed_json_response(
            request,
            400,
            {
                "detail": "Nonce invalide.",
                "nonce": normalized_nonce,
                "server_ts": now_sec,
            },
        )

    norm_empreinte = empreinte.lower()
    anchor = (
        await db.execute(
            select(ManifestAnchor).where(ManifestAnchor.empreinte == norm_empreinte)
        )
    ).scalar_one_or_none()
    if not anchor:
        return build_signed_json_response(
            request,
            404,
            {
                "detail": "Aucune ancre enregistrée.",
                "empreinte": norm_empreinte,
                "statut": "introuvable",
                "nonce": normalized_nonce,
                "server_ts": now_sec,
            },
        )

    return build_signed_json_response(
        request,
        200,
        {
            "empreinte": anchor.empreinte,
            "statut": "active",
            "seq": anchor.seq,
            "state_hash_hex": anchor.state_hash_hex,
            "updated_at": anchor.updated_at.isoformat() if anchor.updated_at else None,
            "nonce": normalized_nonce,
            "server_ts": now_sec,
        },
    )
