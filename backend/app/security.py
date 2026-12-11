import json
import os
import re

import nacl.signing
from fastapi import Request, Response

_HEX_64_RE = re.compile(r"^[0-9a-fA-F]{64}$")


def verifier_signature_ed25519(
    cle_pub_signature_bytes: bytes, message_bytes: bytes, signature_bytes: bytes
) -> bool:
    try:
        verify_key = nacl.signing.VerifyKey(cle_pub_signature_bytes)
        verify_key.verify(message_bytes, signature_bytes)
        return True
    except Exception:  # type: ignore # noqa: BLE001
        return False


def get_registry_signing_key() -> nacl.signing.SigningKey:
    seed_hex = os.getenv("REGISTRY_SIGNING_SEED_HEX", "").strip()
    if not _HEX_64_RE.fullmatch(seed_hex):
        raise RuntimeError(
            "La variable REGISTRY_SIGNING_SEED_HEX (64 caractères hexadécimaux) "
            "doit être configurée pour signer les réponses du registre."
        )
    return nacl.signing.SigningKey(bytes.fromhex(seed_hex))


def build_registry_response_message(chemin: str, statut: int, corps_bytes: bytes) -> bytes:
    return (
        b"VERROU-REGISTRY-RESP-V1\n"
        + chemin.encode("utf-8")
        + b"\n"
        + str(statut).encode("ascii")
        + b"\n"
        + corps_bytes
    )


def sign_registry_response(
    chemin: str,
    statut: int,
    corps_bytes: bytes,
    signing_key: nacl.signing.SigningKey | None = None,
) -> str:
    key = signing_key or get_registry_signing_key()
    message = build_registry_response_message(chemin, statut, corps_bytes)
    return key.sign(message).signature.hex()


def build_signed_json_response(
    request: Request,
    status_code: int,
    payload: dict,
    signing_key: nacl.signing.SigningKey | None = None,
) -> Response:
    corps_bytes = json.dumps(
        payload, separators=(",", ":"), ensure_ascii=False
    ).encode("utf-8")
    sig_hex = sign_registry_response(
        chemin=request.url.path,
        statut=status_code,
        corps_bytes=corps_bytes,
        signing_key=signing_key,
    )
    return Response(
        content=corps_bytes,
        status_code=status_code,
        media_type="application/json",
        headers={
            "X-Registry-Signature": sig_hex,
            "Cache-Control": "no-store",
        },
    )