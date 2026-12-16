import unicodedata

from pydantic import BaseModel, Field, field_validator

HEX_32_PATTERN = r"^[0-9a-fA-F]{32}$"
HEX_64_PATTERN = r"^[0-9a-fA-F]{64}$"
HEX_128_PATTERN = r"^[0-9a-fA-F]{128}$"

_BIDI_AND_FORMAT_EXCLUSIONS = {
    0x200E,
    0x200F,
    *range(0x202A, 0x202F),
    *range(0x2066, 0x206A),
    0xFEFF,
}


class ProfilCreate(BaseModel):
    prenom: str = Field(..., min_length=1, max_length=50)
    cle_pub_chiffrement_hex: str = Field(..., pattern=HEX_64_PATTERN)
    cle_pub_signature_hex: str = Field(..., pattern=HEX_64_PATTERN)
    cle_pub_revoquation_hex: str = Field(..., pattern=HEX_64_PATTERN)
    empreinte: str = Field(..., pattern=HEX_64_PATTERN)
    nonce: str = Field(..., pattern=HEX_32_PATTERN)
    ts: int = Field(..., gt=0)
    signature_enregistrement_hex: str = Field(..., pattern=HEX_128_PATTERN)

    @field_validator("prenom")
    @classmethod
    def valider_prenom(cls, value: str) -> str:
        normalized = unicodedata.normalize("NFC", value)
        for ch in normalized:
            code = ord(ch)
            if (
                code < 32
                or (127 <= code <= 159)
                or code in _BIDI_AND_FORMAT_EXCLUSIONS
                or unicodedata.category(ch) == "Cf"
            ):
                raise ValueError(
                    "Le prénom contient des caractères de contrôle ou bidi interdits."
                )
        cleaned = " ".join(normalized.strip().split())
        if not cleaned:
            raise ValueError("Le prénom contient des caractères invalides ou est vide.")
        return cleaned


class ContactResponse(BaseModel):
    prenom: str
    empreinte: str
    cle_pub_chiffrement_hex: str
    cle_pub_signature_hex: str
    statut: str = "active"
    nonce: str | None = None
    server_ts: int | None = None


class RevoquerIdentiteRequest(BaseModel):
    nonce: str = Field(..., pattern=HEX_32_PATTERN)
    ts: int = Field(..., gt=0)
    signature_hex: str = Field(..., pattern=HEX_128_PATTERN)


BLOB_ID_PATTERN = r"^[a-zA-Z0-9._-]{1,64}$"


class BackupBlobPutRequest(BaseModel):
    bk_sign_pub_hex: str = Field(..., pattern=HEX_64_PATTERN)
    sha256_hex: str = Field(..., pattern=HEX_64_PATTERN)
    size_bytes: int = Field(..., ge=1, le=5_242_880)
    ciphertext_b64: str = Field(..., min_length=4, max_length=7_200_000)
    nonce: str = Field(..., pattern=HEX_32_PATTERN)
    ts: int = Field(..., gt=0)
    signature_hex: str = Field(..., pattern=HEX_128_PATTERN)


class BackupManifestPutRequest(BaseModel):
    empreinte: str = Field(..., pattern=HEX_64_PATTERN)
    bk_sign_pub_hex: str = Field(..., pattern=HEX_64_PATTERN)
    seq: int = Field(..., ge=1)
    manifest_json: str = Field(..., min_length=2, max_length=2_097_152)
    blob_ids: list[str] = Field(default_factory=list, max_length=4096)
    nonce: str = Field(..., pattern=HEX_32_PATTERN)
    ts: int = Field(..., gt=0)
    signature_hex: str = Field(..., pattern=HEX_128_PATTERN)


class ManifestAnchorPutRequest(BaseModel):
    anchor_sign_pub_hex: str = Field(..., pattern=HEX_64_PATTERN)
    seq: int = Field(..., ge=1)
    state_hash_hex: str = Field(..., pattern=HEX_64_PATTERN)
    reset: bool = False
    nonce: str = Field(..., pattern=HEX_32_PATTERN)
    ts: int = Field(..., gt=0)
    signature_hex: str = Field(..., pattern=HEX_128_PATTERN)

