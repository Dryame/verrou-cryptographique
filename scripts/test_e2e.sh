#!/usr/bin/env bash
set -e

API_URL="${API_URL:-http://localhost:8000}"
echo "🚀 Démarrage du test d'intégration V2 sur $API_URL"

python3 - "$API_URL" << 'PYEOF'
import sys
import os
import time
import hashlib
import requests
import nacl.signing
from nacl.public import PrivateKey

API_URL = sys.argv[1]
REGISTRY_PUB_HEX = os.getenv("VITE_REGISTRY_PUBKEY_HEX", "").strip().lower()

def print_step(msg):
    print(f"\n--- {msg} ---")

def verify_server_sig(resp, path, expected_nonce):
    sig_hex = resp.headers.get("X-Registry-Signature", "")
    assert len(sig_hex) == 128, f"Signature serveur manquante sur {path}"
    if REGISTRY_PUB_HEX:
        vk = nacl.signing.VerifyKey(bytes.fromhex(REGISTRY_PUB_HEX))
        msg = (
            b"VERROU-REGISTRY-RESP-V1\n"
            + path.encode("utf-8")
            + b"\n"
            + str(resp.status_code).encode("ascii")
            + b"\n"
            + resp.content
        )
        vk.verify(msg, bytes.fromhex(sig_hex))
    data = resp.json()
    assert data.get("nonce") == expected_nonce, "Nonce discordant"
    return data

box_priv = PrivateKey.generate()
box_pub_hex = box_priv.public_key.encode().hex()
sign_priv = nacl.signing.SigningKey.generate()
sign_pub_hex = sign_priv.verify_key.encode().hex()
revoke_priv = nacl.signing.SigningKey.generate()
revoke_pub_hex = revoke_priv.verify_key.encode().hex()
empreinte = hashlib.blake2b(bytes.fromhex(box_pub_hex) + bytes.fromhex(sign_pub_hex), digest_size=32).hexdigest()

print_step("1. Enregistrement VERROU-REGISTER-V2")
prenom = "AliceTest"
nonce_reg = os.urandom(16).hex()
ts_reg = int(time.time())
msg_reg = f"VERROU-REGISTER-V2\n{empreinte}\n{prenom.encode().hex()}\n{box_pub_hex}\n{sign_pub_hex}\n{revoke_pub_hex}\n{nonce_reg}\n{ts_reg}".encode("utf-8")
sig_reg = sign_priv.sign(msg_reg).signature.hex()

res = requests.post(f"{API_URL}/api/v1/profils", json={
    "prenom": prenom,
    "cle_pub_chiffrement_hex": box_pub_hex,
    "cle_pub_signature_hex": sign_pub_hex,
    "cle_pub_revoquation_hex": revoke_pub_hex,
    "empreinte": empreinte,
    "nonce": nonce_reg,
    "ts": ts_reg,
    "signature_enregistrement_hex": sig_reg,
})
res.raise_for_status()
data = verify_server_sig(res, "/api/v1/profils", nonce_reg)
print("✅ Profil V2 enregistré :", data)

print_step("2. Vérification signée dans l'annuaire")
nonce_get = os.urandom(16).hex()
res = requests.get(f"{API_URL}/api/v1/annuaire/{empreinte}?nonce={nonce_get}")
res.raise_for_status()
data = verify_server_sig(res, f"/api/v1/annuaire/{empreinte}", nonce_get)
assert data["statut"] == "active"
print("✅ Profil actif vérifié et signé :", data)

print_step("3. Révocation VERROU-REVOKE-V2")
nonce_rev = os.urandom(16).hex()
ts_rev = int(time.time())
msg_rev = f"VERROU-REVOKE-V2\n{empreinte}\n{nonce_rev}\n{ts_rev}".encode("utf-8")
sig_rev = revoke_priv.sign(msg_rev).signature.hex()
res = requests.post(
    f"{API_URL}/api/v1/annuaire/{empreinte}/revoquer",
    json={"nonce": nonce_rev, "ts": ts_rev, "signature_hex": sig_rev},
)
res.raise_for_status()
data = verify_server_sig(res, f"/api/v1/annuaire/{empreinte}/revoquer", nonce_rev)
assert data["statut"] == "revoquee"
print("✅ Révocation V2 signée réussie :", data)

print_step("4. Blocage de ré-enregistrement d'une empreinte révoquée")
nonce_rereg = os.urandom(16).hex()
ts_rereg = int(time.time())
msg_rereg = f"VERROU-REGISTER-V2\n{empreinte}\n{prenom.encode().hex()}\n{box_pub_hex}\n{sign_pub_hex}\n{revoke_pub_hex}\n{nonce_rereg}\n{ts_rereg}".encode("utf-8")
sig_rereg = sign_priv.sign(msg_rereg).signature.hex()
res = requests.post(f"{API_URL}/api/v1/profils", json={
    "prenom": prenom,
    "cle_pub_chiffrement_hex": box_pub_hex,
    "cle_pub_signature_hex": sign_pub_hex,
    "cle_pub_revoquation_hex": revoke_pub_hex,
    "empreinte": empreinte,
    "nonce": nonce_rereg,
    "ts": ts_rereg,
    "signature_enregistrement_hex": sig_rereg,
})
assert res.status_code == 403, f"Attendu 403, reçu {res.status_code}"
print("✅ Ré-enregistrement après révocation bloqué (403)")

print("\n🎉 TOUS LES TESTS E2E V2 SONT PASSÉS AVEC SUCCÈS ! 🎉")
PYEOF
