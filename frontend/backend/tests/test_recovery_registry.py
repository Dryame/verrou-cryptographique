import base64
import hashlib
import json
import os
import time
import unittest
from types import SimpleNamespace

os.environ.setdefault("DATABASE_URL", "postgresql+asyncpg://test:test@localhost/test")
TEST_REGISTRY_SEED_HEX = "11" * 32
os.environ["REGISTRY_SIGNING_SEED_HEX"] = TEST_REGISTRY_SEED_HEX

from fastapi import HTTPException
from nacl.signing import SigningKey
from pydantic import ValidationError
from starlette.requests import Request

from app.main import (
    app,
    creer_profil,
    get_backup_blob,
    get_backup_manifest,
    get_manifest_anchor,
    obtenir_profil,
    put_backup_blob,
    put_backup_manifest,
    put_manifest_anchor,
    revoquer_identite,
    verifier_sante,
)
from app.models import BackupBlob, BackupManifest, ManifestAnchor, RegistryNonce
from app.schemas import (
    BackupBlobPutRequest,
    BackupManifestPutRequest,
    ManifestAnchorPutRequest,
    ProfilCreate,
    RevoquerIdentiteRequest,
)
from app.security import build_registry_response_message


def _make_request(
    method: str = "POST", path: str = "/api/v1/annuaire/test/revoquer"
) -> Request:
    scope = {
        "type": "http",
        "http_version": "1.1",
        "method": method,
        "path": path,
        "raw_path": path.encode("ascii"),
        "query_string": b"",
        "headers": [],
        "client": ("127.0.0.1", 12345),
        "server": ("testserver", 80),
        "scheme": "http",
        "app": app,
    }
    return Request(scope)


class FakeResult:
    def __init__(self, value, rows=None):
        self.value = value
        self._rows = rows if rows is not None else []

    def scalar_one_or_none(self):
        return self.value

    def scalar_one(self):
        return self.value

    def all(self):
        return self._rows


class FakeDatabase:
    def __init__(self, identity=None, used_nonces=None):
        self.identity = identity
        self.used_nonces = set(used_nonces or [])
        self.manifests = {}
        self.blobs = {}
        self.anchors = {}
        self.added = []
        self.committed = False
        self.rolled_back = False
        self.last_statement = None

    async def execute(self, statement):
        self.last_statement = statement
        sql = str(statement)
        compiled = statement.compile()
        params = compiled.params

        if "DELETE FROM registry_nonces" in sql:
            return FakeResult(None)
        if "FROM registry_nonces" in sql:
            nonce_val = next(iter(params.values()), None)
            if nonce_val in self.used_nonces:
                return FakeResult(SimpleNamespace(nonce=nonce_val))
            return FakeResult(None)

        if "DELETE FROM backup_blobs" in sql:
            backup_id = params.get("backup_id_1")
            if "blob_id IN" in sql:
                keep_or_drop = set()
                for key, val in params.items():
                    if key.startswith("blob_id_") and isinstance(val, (list, tuple, set)):
                        keep_or_drop.update(val)
                    elif key.startswith("blob_id_") and isinstance(val, str):
                        keep_or_drop.add(val)
                for k in list(self.blobs.keys()):
                    if k[0] == backup_id and k[1] in keep_or_drop:
                        del self.blobs[k]
            else:
                for k in list(self.blobs.keys()):
                    if k[0] == backup_id:
                        del self.blobs[k]
            return FakeResult(None)

        if "coalesce(sum(backup_blobs.size_bytes)" in sql or "sum(backup_blobs.size_bytes)" in sql:
            backup_id = next(iter(params.values()), None)
            total = sum(b.size_bytes for (bid, _), b in self.blobs.items() if bid == backup_id)
            return FakeResult(total)

        if "SELECT backup_blobs.blob_id, backup_blobs.size_bytes" in sql:
            backup_id = next(iter(params.values()), None)
            rows = [
                (blob.blob_id, blob.size_bytes)
                for (bid, _), blob in self.blobs.items()
                if bid == backup_id
            ]
            return FakeResult(None, rows=rows)

        if "FROM backup_blobs" in sql:
            backup_id = params.get("backup_id_1")
            blob_id = params.get("blob_id_1")
            return FakeResult(self.blobs.get((backup_id, blob_id)))

        if "FROM backup_manifests" in sql:
            backup_id = next(iter(params.values()), None)
            return FakeResult(self.manifests.get(backup_id))

        if "FROM manifest_anchors" in sql:
            empreinte = next(iter(params.values()), None)
            return FakeResult(self.anchors.get(empreinte))

        return FakeResult(self.identity)

    def add(self, obj):
        self.added.append(obj)
        if isinstance(obj, RegistryNonce):
            self.used_nonces.add(obj.nonce)
        elif isinstance(obj, BackupManifest):
            self.manifests[obj.backup_id] = obj
        elif isinstance(obj, BackupBlob):
            self.blobs[(obj.backup_id, obj.blob_id)] = obj
        elif isinstance(obj, ManifestAnchor):
            self.anchors[obj.empreinte] = obj

    async def flush(self):
        return None

    async def commit(self):
        self.committed = True

    async def rollback(self):
        self.rolled_back = True


def _verify_server_signature(response, expected_path: str):
    sig_hex = response.headers.get("X-Registry-Signature")
    assert sig_hex, "Missing X-Registry-Signature header"
    verify_key = SigningKey(bytes.fromhex(TEST_REGISTRY_SEED_HEX)).verify_key
    msg = build_registry_response_message(
        expected_path, response.status_code, response.body
    )
    verify_key.verify(msg, bytes.fromhex(sig_hex))
    return json.loads(response.body.decode("utf-8"))


class RecoveryRegistryTests(unittest.IsolatedAsyncioTestCase):
    async def test_valid_v2_recovery_signature_revokes_and_signs_response(self):
        empreinte = "a" * 64
        key = SigningKey.generate()
        nonce = "aa" * 16
        ts = int(time.time())
        identity = SimpleNamespace(
            empreinte=empreinte,
            cle_pub_revoquation=bytes(key.verify_key),
            statut="active",
        )
        database = FakeDatabase(identity)
        signature = (
            key.sign(f"VERROU-REVOKE-V2\n{empreinte}\n{nonce}\n{ts}".encode("utf-8"))
            .signature.hex()
        )
        path = f"/api/v1/annuaire/{empreinte}/revoquer"
        response = await revoquer_identite(
            _make_request("POST", path),
            empreinte.upper(),
            RevoquerIdentiteRequest(nonce=nonce, ts=ts, signature_hex=signature),
            database,
        )

        body = _verify_server_signature(response, path)
        self.assertEqual(body["statut"], "revoquee")
        self.assertEqual(body["nonce"], nonce)
        self.assertEqual(identity.statut, "revoquee")
        self.assertTrue(database.committed)

    async def test_invalid_recovery_signature_does_not_revoke_identity(self):
        empreinte = "b" * 64
        recovery_key = SigningKey.generate()
        other_key = SigningKey.generate()
        nonce = "bb" * 16
        ts = int(time.time())
        identity = SimpleNamespace(
            empreinte=empreinte,
            cle_pub_revoquation=bytes(recovery_key.verify_key),
            statut="active",
        )
        database = FakeDatabase(identity)
        signature = (
            other_key.sign(
                f"VERROU-REVOKE-V2\n{empreinte}\n{nonce}\n{ts}".encode("utf-8")
            ).signature.hex()
        )

        with self.assertRaises(HTTPException) as error:
            await revoquer_identite(
                _make_request(),
                empreinte,
                RevoquerIdentiteRequest(nonce=nonce, ts=ts, signature_hex=signature),
                database,
            )

        self.assertEqual(error.exception.status_code, 403)
        self.assertEqual(identity.statut, "active")
        self.assertFalse(database.committed)

    async def test_nonce_replay_and_expired_timestamp_rejected(self):
        empreinte = "d" * 64
        key = SigningKey.generate()
        nonce = "cc" * 16
        ts = int(time.time())
        identity = SimpleNamespace(
            empreinte=empreinte,
            cle_pub_revoquation=bytes(key.verify_key),
            statut="active",
        )
        database = FakeDatabase(identity, used_nonces={nonce})
        signature = (
            key.sign(f"VERROU-REVOKE-V2\n{empreinte}\n{nonce}\n{ts}".encode("utf-8"))
            .signature.hex()
        )

        with self.assertRaises(HTTPException) as replay_err:
            await revoquer_identite(
                _make_request(),
                empreinte,
                RevoquerIdentiteRequest(nonce=nonce, ts=ts, signature_hex=signature),
                database,
            )
        self.assertEqual(replay_err.exception.status_code, 409)

        old_ts = ts - 400
        old_sig = (
            key.sign(
                f"VERROU-REVOKE-V2\n{empreinte}\n{'dd' * 16}\n{old_ts}".encode("utf-8")
            ).signature.hex()
        )
        with self.assertRaises(HTTPException) as ts_err:
            await revoquer_identite(
                _make_request(),
                empreinte,
                RevoquerIdentiteRequest(nonce="dd" * 16, ts=old_ts, signature_hex=old_sig),
                database,
            )
        self.assertEqual(ts_err.exception.status_code, 400)

    async def test_revoked_fingerprint_cannot_be_reregistered(self):
        box_pub = b"\x10" * 32
        sign_key = SigningKey.generate()
        sign_pub = bytes(sign_key.verify_key)
        revoke_pub = b"\x20" * 32
        empreinte = hashlib.blake2b(box_pub + sign_pub, digest_size=32).hexdigest()
        nonce = "ee" * 16
        ts = int(time.time())
        prenom = "Alice"
        msg = (
            f"VERROU-REGISTER-V2\n{empreinte}\n{prenom.encode().hex()}\n"
            f"{box_pub.hex()}\n{sign_pub.hex()}\n{revoke_pub.hex()}\n{nonce}\n{ts}"
        ).encode("utf-8")
        sig = sign_key.sign(msg).signature.hex()

        revoked_identity = SimpleNamespace(
            empreinte=empreinte,
            cle_pub_chiffrement=box_pub,
            cle_pub_signature=sign_pub,
            statut="revoquee",
            utilisateur=SimpleNamespace(prenom=prenom),
        )
        database = FakeDatabase(revoked_identity)

        with self.assertRaises(HTTPException) as err:
            await creer_profil(
                _make_request("POST", "/api/v1/profils"),
                ProfilCreate(
                    prenom=prenom,
                    cle_pub_chiffrement_hex=box_pub.hex(),
                    cle_pub_signature_hex=sign_pub.hex(),
                    cle_pub_revoquation_hex=revoke_pub.hex(),
                    empreinte=empreinte,
                    nonce=nonce,
                    ts=ts,
                    signature_enregistrement_hex=sig,
                ),
                database,
            )
        self.assertEqual(err.exception.status_code, 403)

    async def test_obtenir_profil_signs_active_and_404_responses(self):
        empreinte = "c" * 64
        nonce = "12" * 16
        identity = SimpleNamespace(
            empreinte=empreinte,
            cle_pub_chiffrement=b"\x01" * 32,
            cle_pub_signature=b"\x02" * 32,
            statut="active",
            utilisateur=SimpleNamespace(prenom="Idrissa"),
        )
        path = f"/api/v1/annuaire/{empreinte.upper()}"
        database = FakeDatabase(identity)
        resp_200 = await obtenir_profil(
            _make_request("GET", path), empreinte.upper(), nonce, database
        )
        self.assertEqual(resp_200.status_code, 200)
        body_200 = _verify_server_signature(resp_200, path)
        self.assertEqual(body_200["empreinte"], empreinte)
        self.assertEqual(body_200["nonce"], nonce)

        database_404 = FakeDatabase(None)
        resp_404 = await obtenir_profil(
            _make_request("GET", path), empreinte.upper(), nonce, database_404
        )
        self.assertEqual(resp_404.status_code, 404)
        body_404 = _verify_server_signature(resp_404, path)
        self.assertEqual(body_404["statut"], "introuvable")
        self.assertEqual(body_404["nonce"], nonce)

    async def test_health_endpoint_and_disabled_docs_by_default(self):
        result = await verifier_sante()
        self.assertEqual(result, {"status": "ok"})
        self.assertIsNone(app.docs_url)
        self.assertIsNone(app.openapi_url)

    def test_schemas_validate_hex_format_and_reject_invalid_inputs(self):
        valid = ProfilCreate(
            prenom="  Idrissa  ",
            cle_pub_chiffrement_hex="a" * 64,
            cle_pub_signature_hex="b" * 64,
            cle_pub_revoquation_hex="c" * 64,
            empreinte="d" * 64,
            nonce="1a" * 16,
            ts=int(time.time()),
            signature_enregistrement_hex="e" * 128,
        )
        self.assertEqual(valid.prenom, "Idrissa")

        nfc_valid = ProfilCreate(
            prenom="  Idrissa\u0020\u0020Yame\u0301ogo  ",
            cle_pub_chiffrement_hex="a" * 64,
            cle_pub_signature_hex="b" * 64,
            cle_pub_revoquation_hex="c" * 64,
            empreinte="d" * 64,
            nonce="1a" * 16,
            ts=int(time.time()),
            signature_enregistrement_hex="e" * 128,
        )
        self.assertEqual(nfc_valid.prenom, "Idrissa Yam\u00e9ogo")

        with self.assertRaises(ValidationError):
            ProfilCreate(
                prenom="Idrissa\u202eAdmin",
                cle_pub_chiffrement_hex="a" * 64,
                cle_pub_signature_hex="b" * 64,
                cle_pub_revoquation_hex="c" * 64,
                empreinte="d" * 64,
                nonce="1a" * 16,
                ts=int(time.time()),
                signature_enregistrement_hex="e" * 128,
            )

        with self.assertRaises(ValidationError):
            ProfilCreate(
                prenom="Idrissa",
                cle_pub_chiffrement_hex="z" * 64,
                cle_pub_signature_hex="b" * 64,
                cle_pub_revoquation_hex="c" * 64,
                empreinte="d" * 64,
                nonce="1a" * 16,
                ts=int(time.time()),
                signature_enregistrement_hex="e" * 128,
            )

        with self.assertRaises(ValidationError):
            RevoquerIdentiteRequest(nonce="bad", ts=123, signature_hex="not-hex")

    async def test_backup_blobs_and_manifest_monotonic_and_pruning(self):
        backup_key = SigningKey.generate()
        bk_pub_hex = bytes(backup_key.verify_key).hex()
        backup_id = "12" * 32
        empreinte = "ab" * 32
        database = FakeDatabase()
        ts = int(time.time())

        # 1. Déposer deux blobs chiffrés signés (dont 1 obsolète ensuite)
        for idx, blob_id in enumerate(("meta_s1_0", "stale_blob")):
            raw_cipher = f"cipher-payload-{idx}".encode("utf-8")
            sha_hex = hashlib.sha256(raw_cipher).hexdigest()
            nonce = f"{10 + idx:02x}" * 16
            msg = (
                f"VERROU-BACKUP-BLOB-PUT-V1\n{backup_id}\n{blob_id}\n"
                f"{sha_hex}\n{len(raw_cipher)}\n{nonce}\n{ts}"
            ).encode("utf-8")
            sig_hex = backup_key.sign(msg).signature.hex()
            put_path = f"/api/v1/backups/{backup_id}/blobs/{blob_id}"
            resp = await put_backup_blob(
                _make_request("PUT", put_path),
                backup_id,
                blob_id,
                BackupBlobPutRequest(
                    bk_sign_pub_hex=bk_pub_hex,
                    sha256_hex=sha_hex,
                    size_bytes=len(raw_cipher),
                    ciphertext_b64=base64.b64encode(raw_cipher).decode("ascii"),
                    nonce=nonce,
                    ts=ts,
                    signature_hex=sig_hex,
                ),
                database,
            )
            body = _verify_server_signature(resp, put_path)
            self.assertEqual(body["blob_id"], blob_id)

        # 2. Publier le manifeste seq=1 en ne gardant que meta_s1_0 (stale_blob purgé)
        manifest_json = json.dumps({"format": "VERROU-REMOTE-BACKUP-V1", "seq": 1})
        manifest_sha = hashlib.sha256(manifest_json.encode("utf-8")).hexdigest()
        man_nonce = "21" * 16
        man_msg = (
            f"VERROU-BACKUP-MANIFEST-V1\n{backup_id}\n{empreinte}\n1\n{manifest_sha}\n{man_nonce}\n{ts}"
        ).encode("utf-8")
        man_sig = backup_key.sign(man_msg).signature.hex()
        man_path = f"/api/v1/backups/{backup_id}/manifest"
        man_resp = await put_backup_manifest(
            _make_request("PUT", man_path),
            backup_id,
            BackupManifestPutRequest(
                empreinte=empreinte,
                bk_sign_pub_hex=bk_pub_hex,
                seq=1,
                manifest_json=manifest_json,
                blob_ids=["meta_s1_0"],
                nonce=man_nonce,
                ts=ts,
                signature_hex=man_sig,
            ),
            database,
        )
        man_body = _verify_server_signature(man_resp, man_path)
        self.assertEqual(man_body["seq"], 1)
        self.assertNotIn((backup_id, "stale_blob"), database.blobs)
        self.assertIn((backup_id, "meta_s1_0"), database.blobs)

        # 3. Retenter seq=1 -> conflit 409 anti-rollback
        man_nonce_2 = "22" * 16
        man_sig_2 = backup_key.sign(
            f"VERROU-BACKUP-MANIFEST-V1\n{backup_id}\n{empreinte}\n1\n{manifest_sha}\n{man_nonce_2}\n{ts}".encode("utf-8")
        ).signature.hex()
        with self.assertRaises(HTTPException) as seq_err:
            await put_backup_manifest(
                _make_request("PUT", man_path),
                backup_id,
                BackupManifestPutRequest(
                    empreinte=empreinte,
                    bk_sign_pub_hex=bk_pub_hex,
                    seq=1,
                    manifest_json=manifest_json,
                    blob_ids=["meta_s1_0"],
                    nonce=man_nonce_2,
                    ts=ts,
                    signature_hex=man_sig_2,
                ),
                database,
            )
        self.assertEqual(seq_err.exception.status_code, 409)

        # 4. Récupérer manifeste et blob signés
        get_man_nonce = "23" * 16
        get_man_sig = backup_key.sign(
            f"VERROU-BACKUP-MANIFEST-GET-V1\n{backup_id}\n{get_man_nonce}\n{ts}".encode("utf-8")
        ).signature.hex()
        get_man_resp = await get_backup_manifest(
            _make_request("GET", man_path),
            backup_id,
            get_man_nonce,
            ts,
            get_man_sig,
            database,
        )
        get_man_body = _verify_server_signature(get_man_resp, man_path)
        self.assertEqual(get_man_body["seq"], 1)

        get_blob_path = f"/api/v1/backups/{backup_id}/blobs/meta_s1_0"
        get_blob_nonce = "24" * 16
        get_blob_sig = backup_key.sign(
            f"VERROU-BACKUP-BLOB-GET-V1\n{backup_id}\nmeta_s1_0\n{get_blob_nonce}\n{ts}".encode("utf-8")
        ).signature.hex()
        get_blob_resp = await get_backup_blob(
            _make_request("GET", get_blob_path),
            backup_id,
            "meta_s1_0",
            get_blob_nonce,
            ts,
            get_blob_sig,
            database,
        )
        get_blob_body = _verify_server_signature(get_blob_resp, get_blob_path)
        self.assertEqual(
            base64.b64decode(get_blob_body["ciphertext_b64"]),
            b"cipher-payload-0",
        )

    async def test_manifest_anchor_monotonic_rollback_and_reset_and_revoked_block(self):
        sign_key = SigningKey.generate()
        sign_pub = bytes(sign_key.verify_key)
        sign_pub_hex = sign_pub.hex()
        empreinte = "ef" * 32
        identity = SimpleNamespace(
            empreinte=empreinte,
            cle_pub_signature=sign_pub,
            statut="active",
        )
        database = FakeDatabase(identity)
        ts = int(time.time())
        anchor_path = f"/api/v1/anchors/{empreinte}"

        # 1. Créer ancre seq=3
        nonce_1 = "31" * 16
        hash_1 = "aa" * 32
        sig_1 = sign_key.sign(
            f"VERROU-ANCHOR-V1\n{empreinte}\n3\n{hash_1}\nmonotonic\n{nonce_1}\n{ts}".encode("utf-8")
        ).signature.hex()
        resp_1 = await put_manifest_anchor(
            _make_request("PUT", anchor_path),
            empreinte,
            ManifestAnchorPutRequest(
                anchor_sign_pub_hex=sign_pub_hex,
                seq=3,
                state_hash_hex=hash_1,
                reset=False,
                nonce=nonce_1,
                ts=ts,
                signature_hex=sig_1,
            ),
            database,
        )
        body_1 = _verify_server_signature(resp_1, anchor_path)
        self.assertEqual(body_1["seq"], 3)

        # 2. Tentative de rollback seq=2 sans reset -> rejet 409
        nonce_2 = "32" * 16
        sig_2 = sign_key.sign(
            f"VERROU-ANCHOR-V1\n{empreinte}\n2\n{hash_1}\nmonotonic\n{nonce_2}\n{ts}".encode("utf-8")
        ).signature.hex()
        with self.assertRaises(HTTPException) as rb_err:
            await put_manifest_anchor(
                _make_request("PUT", anchor_path),
                empreinte,
                ManifestAnchorPutRequest(
                    anchor_sign_pub_hex=sign_pub_hex,
                    seq=2,
                    state_hash_hex=hash_1,
                    reset=False,
                    nonce=nonce_2,
                    ts=ts,
                    signature_hex=sig_2,
                ),
                database,
            )
        self.assertEqual(rb_err.exception.status_code, 409)

        # 3. Reset explicite après restauration (seq=4) -> accepté
        nonce_3 = "33" * 16
        hash_2 = "bb" * 32
        sig_3 = sign_key.sign(
            f"VERROU-ANCHOR-V1\n{empreinte}\n4\n{hash_2}\nreset\n{nonce_3}\n{ts}".encode("utf-8")
        ).signature.hex()
        resp_3 = await put_manifest_anchor(
            _make_request("PUT", anchor_path),
            empreinte,
            ManifestAnchorPutRequest(
                anchor_sign_pub_hex=sign_pub_hex,
                seq=4,
                state_hash_hex=hash_2,
                reset=True,
                nonce=nonce_3,
                ts=ts,
                signature_hex=sig_3,
            ),
            database,
        )
        body_3 = _verify_server_signature(resp_3, anchor_path)
        self.assertEqual(body_3["seq"], 4)

        # 4. GET signé de l'ancre
        get_nonce = "34" * 16
        get_resp = await get_manifest_anchor(
            _make_request("GET", anchor_path),
            empreinte,
            get_nonce,
            database,
        )
        get_body = _verify_server_signature(get_resp, anchor_path)
        self.assertEqual(get_body["seq"], 4)
        self.assertEqual(get_body["state_hash_hex"], hash_2)

        # 5. Identité révoquée -> mise à jour ancre refusée (403)
        identity.statut = "revoquee"
        nonce_4 = "35" * 16
        sig_4 = sign_key.sign(
            f"VERROU-ANCHOR-V1\n{empreinte}\n5\n{hash_2}\nmonotonic\n{nonce_4}\n{ts}".encode("utf-8")
        ).signature.hex()
        with self.assertRaises(HTTPException) as rev_err:
            await put_manifest_anchor(
                _make_request("PUT", anchor_path),
                empreinte,
                ManifestAnchorPutRequest(
                    anchor_sign_pub_hex=sign_pub_hex,
                    seq=5,
                    state_hash_hex=hash_2,
                    reset=False,
                    nonce=nonce_4,
                    ts=ts,
                    signature_hex=sig_4,
                ),
                database,
            )
        self.assertEqual(rev_err.exception.status_code, 403)

