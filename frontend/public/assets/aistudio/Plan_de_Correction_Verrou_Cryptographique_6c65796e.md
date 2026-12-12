**PROJET VERROU CRYPTOGRAPHIQUE (FASOLOCK)**

**Plan de Correction et Démarche de Remédiation Sécurité**

*Document de pilotage fusionnant l’audit technique du dépôt GitHub Dryame/verrou-cryptographique (commit 6f5b137) et les spécifications du Plan de remédiation v4.0.*

|**Paramètre**|**Valeur**|
| :- | :- |
|**Dépôt audité**|https://github.com/Dryame/verrou-cryptographique (commit 6f5b137, lecture seule)|
|**Périmètre technique**|Backend FastAPI + PostgreSQL (backend/, db/), Frontend React/TS (frontend/), CI/CD (.github/workflows/), Docker|
|**Référentiel cible**|Architecture VLK3 (secretstream XChaCha20-Poly1305), coffre local chiffré v2, registre signé Ed25519, kit 24 mots|
|**Date du document**|09 décembre 2026|

|<p>**Principe directeur de la démarche**</p><p>Les primitives cryptographiques retenues (X25519, Ed25519, BLAKE2b, Argon2id, XChaCha20-Poly1305) sont solides. Les vulnérabilités proviennent de l’assemblage actuel (VLK2), de régressions backend non détectées, d’un fallback fail-open côté client et de failles d’intégration (XSS sur pièces jointes, absence de CSP). La démarche procède par phases incrémentales : d’abord corriger les pannes et risques P0 sur l’existant, puis bâtir la persistance locale, déployer VLK3 et le registre signé, durcir le web, et enfin livrer la sauvegarde et la récupération.</p>|
| :- |

# **1. Écarts critiques constatés entre le code réel et le Plan v4.0**
L’inspection complète du code source réel a révélé des dysfonctionnements bloquants qui n’étaient pas visibles lors de la conception théorique du Plan v4.0, tout en confirmant plusieurs hypothèses sur la perte perçue des données.

|**Constat réel dans le code**|**Localisation exacte**|**Impact & traitement à appliquer**|
| :- | :- | :- |
|**Révocation API en HTTP 500 systématique**|backend/app/main.py (L153, L160) vs models.py (L38)|Le code lit cle\_pub\_revocation au lieu de cle\_pub\_revoquation et vérifie VERROU-REVOQUE-V1 au lieu de VERROU-REVOKE-V1. Corriger immédiatement en Phase 0.|
|**Fallback fail-open silencieux en localStorage**|frontend/src/crypto/recoveryRegistry.ts (L4, L37-L159), deploy.yml|Sans VITE\_API\_BASE\_URL en CI, le client bascule sur localStorage, accepte les contacts absents et révoque sans vérifier la signature. Supprimer ce fallback en Phase 0.|
|**Connexion hors-ligne bloquée**|frontend/src/App.tsx (L646)|handleLogin appelle enregistrerIdentite() à chaque login, empêchant l’ouverture du coffre hors ligne dès qu’un serveur est configuré. N’enregistrer qu’à l’inscription.|
|**Perte apparente de contacts/messages**|identityStore.ts (L57), App.tsx (L463), settingsStore.ts (L23)|contactsStore existe bien, mais login crée silencieusement une nouvelle identité si la casse diffère, avale les erreurs de chargement et n’archive pas les envois par défaut. Traité en Phase 1.|
|**XSS possible via blob: / MIME forgé**|filePreview.ts (L4-L30), App.tsx (L1759-L1986)|Un fichier nommé .pdf avec mimeType text/html ou SVG peut s’exécuter via <object>/<embed> ou ouverture en onglet blob:. Restreindre l’aperçu aux images matricielles (Phase 0).|
|**Rate-limiting ciblé inactif & tests cassés**|backend/app/routers/\*, Dockerfile (L20), test\_recovery\_registry.py|Les routeurs 5/min ne sont pas montés dans main.py, uvicorn ignore X-Forwarded-For et les tests backend échouent face au code actuel. Aligner en Phase 0.|
|**Absence réelle de CSP & polices externes**|frontend/index.html (L19-L21), security\_middleware.py|Aucune CSP n’est présente contrairement à SECURITY.md ; Google Fonts est chargé en externe. Auto-héberger les polices et activer la CSP en Phase 3.|

# **2. Démarche détaillée de correction (5 Phases)**
## **Phase 0 — Urgences immédiates sur l’existant (P0 · Avant toute mise en ligne)**
Objectif : rétablir le fonctionnement de la révocation, supprimer les contournements silencieux du registre et éliminer le risque XSS immédiat avant toute refonte protocolaire.
### **0.1. Réparer et sécuriser le backend FastAPI**
**•  Révocation V1 :** Dans backend/app/main.py (revoquer\_identite), remplacer cle.cle\_pub\_revocation par cle.cle\_pub\_revoquation et aligner le message signé sur VERROU-REVOKE-V1.

**•  Normalisation SQL :** Appliquer empreinte.lower() dans les requêtes SQL de obtenir\_profil et revoquer\_identite.

**•  Rate limiting effectif :** Appliquer @limiter.limit("5/minute") directement sur /api/v1/profils et /api/v1/annuaire/{empreinte}/revoquer dans main.py, et ajouter --proxy-headers à uvicorn dans backend/Dockerfile.

**•  Schéma Pydantic :** Dans backend/app/schemas.py (ProfilCreate), valider le format hexadécimal par regex, retirer sel\_derivation\_hex (R-8) et borner ou retirer argon2\_memoire / argon2\_iterations.

**•  Tests & santé :** Ajouter GET /health, désactiver /docs et /openapi.json hors environnement development, corriger CORS\_ORIGINS / allow\_credentials=False, et resynchroniser backend/tests/test\_recovery\_registry.py.
### **0.2. Supprimer le contournement fail-open côté frontend**
**•  Registre local :** Dans frontend/src/crypto/recoveryRegistry.ts, supprimer shouldUseLocalRegistryFallback, enregistrerIdentiteLocal, verifierIdentiteActiveLocal et revoquerIdentiteLocal.

**•  Configuration CI :** Configurer VITE\_API\_BASE\_URL dans .github/workflows/deploy.yml et imposer un échec explicite (fail-closed) avec AbortController (timeout 10 s) et plafond de réponse (16 Ko).

**•  Connexion hors-ligne :** Dans frontend/src/App.tsx (handleLogin), n’appeler enregistrerIdentite qu’en mode inscription (authMode === "register") pour ne jamais bloquer le déverrouillage local hors ligne.
### **0.3. Neutraliser le XSS sur les pièces jointes et durcir l’inscription**
**•  Aperçu sûr (F-2) :** Dans frontend/src/utils/filePreview.ts et App.tsx, supprimer <object>, <embed> et le lien target="\_blank" sur les URL blob:.

**•  Détection binaire :** Contrôler la signature binaire (magic bytes) pour n’afficher en aperçu <img> que PNG, JPEG, GIF et WebP ; forcer application/octet-stream et l’attribut download assaini pour tout autre format (PDF, SVG, HTML, bureautique).

**•  Phrase secrète :** Exiger au moins 12 caractères avec indicateur de robustesse lors de la création de compte (sans casser l’ouverture des comptes historiques).
### **0.4. Nettoyage du dépôt et hygiène Docker**
**•  Code mort :** Supprimer l’ancien prototype src/App.tsx (et package.json racine), le dossier inutilisé backend/app/routers/, le fichier parasite backend/42┆ et le script obsolète scripts/backend\_deploy\_security.sh.

**•  Docker Compose :** Ne plus publier le port PostgreSQL 5432:5432 sur 0.0.0.0 dans docker-compose.yml (limiter à 127.0.0.1 ou au réseau interne Docker).

|<p>**Critère de validation — Phase 0**</p><p>Tests unitaires backend verts ; test E2E de révocation V1 réussi ; aucun fallback localStorage présent ; connexion locale possible sans réseau ; un fichier HTML ou SVG renommé en .pdf est téléchargé en octet-stream sans jamais s’exécuter.</p>|
| :- |

## **Phase 1 — Socle d’identité et persistance fiable du coffre (P0 · Plan v4.0 Phase 0)**
Objectif : éliminer définitivement toute perte silencieuse de contacts ou de messages et isoler chaque usage cryptographique par une dérivation de sous-clés dédiée.
### **1.1. Refondre identityStore.ts (I-1 à I-6, I-10)**
**•  Format 2 authentifié :** Chiffrer le bloc privé en XChaCha20-Poly1305 avec AAD couvrant username, kdfParams, salt, les 3 clés publiques et pwNorm ; vérifier à l’ouverture que les clés publiques correspondent aux privées.

**•  Argon2id MODERATE :** Passer à MODERATE (3 passes, 256 Mo) avec repli automatique sur INTERACTIVE si la mémoire WASM échoue sur mobile ; séparer les erreurs (ressources vs mot de passe/altération vs corruption).

**•  Normalisation & non-création silencieuse :** Normaliser le nom d’identité (trim + NFC + insensible à la casse) et refuser de créer une nouvelle identité silencieusement lors d’une tentative de connexion.

**•  Clé racine & 4 sous-clés :** Générer une cleRacine aléatoire (32 octets) dans le bloc protégé et dériver par crypto\_kdf\_derive\_from\_key les 4 sous-clés : VLKVAULT (coffre), VLKINDEX (étiquettes), VLKFILES (enveloppe fichiers), VLKMANIF (MAC manifeste).

**•  Verrouillage sûr :** Créer verrouillerSession() pour fermer toutes les connexions IndexedDB et effacer les clés en mémoire (sodium.memzero), sans jamais appeler deleteDatabase lors d’une déconnexion.
### **1.2. Refondre vaultStore.ts et contactsStore.ts en base v2 (V-1, V-2, V-5, V-8, V-10, H-3)**
**•  Validation d’empreinte :** Vérifier ^[0-9a-f]{64}$ avant toute ouverture de base IndexedDB.

**•  Base v2 chiffrée :** Créer les stores contacts, messages, fichiers, blocs, vus et meta. Chiffrer chaque enregistrement dans vaultStore sous VLKVAULT avec AAD (type | empreinte | id | version) et stockage binaire Uint8Array.

**•  Persistance immédiate :** Enregistrer les contacts (avec état « vérifié hors-bande ») et chaque message envoyé (copie locale avant/après envoi) ou reçu immédiatement, avec relecture de contrôle après écriture.

**•  Visibilité des erreurs :** Supprimer tout .catch() silencieux ; afficher une erreur explicite si le déchiffrement échoue ; appeler navigator.storage.persist() et ajouter l’écran diagnostique « État du stockage » (H-3).

|<p>**Critère de validation — Phase 1**</p><p>Déconnexion puis reconnexion restaure 100 % des contacts, messages envoyés et messages reçus ; une altération d’enregistrement en base lève une erreur explicite ; migration vérifiée depuis les identités historiques.</p>|
| :- |

## **Phase 2 — Protocole VLK3 en flux, Anti-rejeu & Registre signé (P0 · Plan v4.0 Phase 1)**
Objectif : remplacer l’enveloppe monolithique VLK2: par un conteneur binaire en flux sécurisé pour les fichiers de toute taille et authentifier cryptographiquement toutes les réponses du registre.
### **2.1. Implémenter le conteneur VLK3 en flux (vlkStream.ts · C-1 à C-3, C-5, F-1, F-3)**
**•  Flux XChaCha20-Poly1305 :** Créer vlkStream.ts exécuté dans un Web Worker (blocs de 1 Mio, contre-pression, progression, annulation propre via AbortController).

**•  En-tête lié & AAD :** Inclure v=3, expediteur, destinataire, msgId (16 octets), ts, bloc, ss et cleScellee (X25519) dans un en-tête JSON <= 4 Kio ; lier son haché BLAKE2b (VERROU-AD-V1) en AD de chaque bloc ; placer les métadonnées fichier dans le bloc 0 chiffré.

**•  Signature flux & relecture :** Signer en Ed25519 VERROU-MSG-V1\n + BLAKE2b du flux complet en pied (64 octets), appliquer Padmé plafonné (+1 Mio max de zéros), et imposer une relecture vérifiée en 2 passes au déchiffrement (stockage temporaire par blocs sur IndexedDB/OPFS si flux non-Blob).

**•  Stockage par blocs & anti-rejeu :** Re-chiffrer les fichiers reçus bloc par bloc sous cleFichier enveloppée par VLKFILES (V-9), puis insérer msgId dans le store vus atomiquement avec le statut complet (V-3).

**•  Séparation coffre / réseau :** La réouverture d’une archive depuis le Coffre lit directement les données sous VLKVAULT/cleFichier et ne passe jamais par l’anti-rejeu vus. Conserver VLK2 en lecture seule avec avertissement.
### **2.2. Déployer le registre signé côté client et serveur (R-1 à R-5)**
**•  Clé épinglée :** Configurer VITE\_REGISTRY\_PUBKEY\_HEX côté frontend (refus dur si absente) et envoyer un nonce aléatoire (16 octets) sur chaque consultation.

**•  Réponses signées :** Côté FastAPI, signer toutes les réponses (active, révoquée et 404) avec la clé Ed25519 du registre sur VERROU-REGISTRY-RESP-V1\nchemin\nstatut\ncorps.

**•  Enregistrement & révocation V2 :** Passer à VERROU-REGISTER-V2 (incluant prénom encodé en hex, nonce, ts) et VERROU-REVOKE-V2 (nonce, ts), vérifier les nonces en base sur fenêtre ±5 min, et interdire tout ré-enregistrement d’une empreinte révoquée.

|<p>**Critère de validation — Phase 2**</p><p>Les 106 tests d’attaque du prototype (modification d’octet, troncature, permutation, re-signature, rejeu, mauvais destinataire, source modifiée entre 2 passes) passent en suite Vitest/Pytest sur le code réel.</p>|
| :- |

## **Phase 3 — Durcissement Web, SAS 66 bits & Qualité de code (P1 · Plan v4.0 Phase 3)**
Objectif : fermer les vecteurs XSS/supply-chain, renforcer la vérification d’identité humaine et modulariser la base de code.
### **3.1. CSP stricte, Trusted Types et chaîne de build (H-1, H-5)**
**•  Auto-hébergement des polices :** Retirer les appels externes fonts.googleapis.com / fonts.gstatic.com de frontend/index.html et vite.config.ts et servir Manrope, Sora et JetBrains Mono en local.

**•  Politique CSP :** Appliquer default-src 'self', object-src 'none', base-uri 'none', frame-ancestors 'none', aucun script inline, et connect-src restreint à l’API ; déployer Trusted Types en Report-Only puis bloquant.

**•  CI/CD complète :** Enrichir .github/workflows/deploy.yml pour exécuter npm run lint, tsc --noEmit, les tests crypto frontend et les tests backend avant tout déploiement.
### **3.2. SAS 66 bits, vérification obligatoire & modularisation (C-4, C-6, C-7, V-11, H-6)**
**•  SAS & contacts :** Dériver un SAS à 4x5 chiffres (~66 bits sans biais) étiqueté VERROU-SAS-V1, assainir le prénom (NFC, sans contrôle ni bidi), et imposer la confirmation hors-bande du contact avant le premier envoi.

**•  Multi-onglets & surveillance :** Coordonner les imports et migrations via navigator.locks + BroadcastChannel (V-11), ajouter l’auto-surveillance de sa fiche au registre (H-6) et le code de révocation V2 avec somme de contrôle (C-7).

**•  Refactoring :** Découper frontend/src/App.tsx (2 017 lignes) en hooks dédiés (auth/session, chiffrement, déchiffrement, coffre, contacts) et supprimer bytesToDataUrl pour éviter de dupliquer les gros fichiers en RAM.

|<p>**Critère de validation — Phase 3**</p><p>CSP active sans violation en console ; verrouillage auto actif après inactivité et masquage d’onglet ; pipeline CI vert ; temps Argon2id MODERATE mesuré sur mobile (H-8).</p>|
| :- |

## **Phase 4 — Récupération après perte/vol & Sauvegarde (P1 · Plan v4.0 Phase 2)**
Objectif : permettre la restauration complète sur un nouvel appareil et l’exclusion d’un téléphone volé sans exposer aucune clé au serveur.
### **4.1. Kit de 24 mots et sauvegarde fichier .vlkbackup (B-1, B-3, B-4, B-7)**
**•  Kit aléatoire :** Générer une clé RK de 256 bits via randombytes\_buf, l’encoder en 24 mots via @scure/bip39 (confirmation par 3 mots, jamais stockée en local) et dériver VLKBKENC, VLKBKLOC, VLKBKSIG, VLKBKFIL.

**•  Contenu complet :** Inclure la graine de révocation dans le paquet d’identité sauvegardé (en plus de box, sign et cleRacine) afin de pouvoir révoquer après un vol même sans le code papier séparé.

**•  Export hors-ligne & test :** Livrer l’export/restauration en flux .vlkbackup (B-3), la restauration sur appareil vierge avec nouveau mot secret (B-4) et l’outil de vérification à blanc du kit (B-7).
### **4.2. Serveur de sauvegarde chiffrée, rotation & ancrage (B-2, B-5, B-6, H-7)**
**•  API de sauvegarde :** Stocker uniquement des blobs opaques et un manifeste signé par VLKBKSIG avec compteur strictement croissant, quotas par emplacement et rate-limiting.

**•  Rotation après vol (B-5) :** Révoquer l’ancienne empreinte au registre, générer nouvelles clés + nouvelle racine + nouveau kit, re-chiffrer les enregistrements et ré-envelopper les cleFichier sans toucher aux blocs, puis notifier les contacts.

**•  Ancrage du manifeste (H-7) :** Déposer périodiquement un ancrage signé (VERROU-ANCHOR-V1) pour détecter un retour en arrière de la base locale, avec réinitialisation dédiée lors d’une restauration volontaire.

|<p>**Critère de validation — Phase 4**</p><p>Restauration complète sur navigateur vierge depuis les 24 mots et depuis .vlkbackup ; rotation après vol bloque l’ancienne identité tout en conservant les archives ; aucune clé privée ni RK transmise au serveur.</p>|
| :- |

# **3. Synthèse de pilotage et éléments différés**

|**Phase**|**Priorité**|**Livrables clés**|**Prérequis / Dépendances**|
| :- | :- | :- | :- |
|**Phase 0**|P0 (Immédiat)|Fix révocation V1, suppression fallback localStorage, fix XSS aperçu, login hors-ligne, nettoyage code mort & Docker|Aucun — à exécuter en premier sur la branche principale|
|**Phase 1**|P0|identityStore v2 (clé racine + 4 sous-clés, MODERATE, verrouillerSession), vaultStore v2 chiffré + contacts + État stockage|Phase 0 terminée ; audit complet de déconnexion validé|
|**Phase 2**|P0|vlkStream.ts (VLK3 flux, Worker, 2 passes, Padmé), blocs 1 Mio + store vus atomique, registre Ed25519 signé (R-1 à R-5)|Phase 1 (sous-clés I-4 et stores v2 V-5 en place)|
|**Phase 3**|P1|CSP stricte + polices locales + Trusted Types, SAS 66 bits, vérif hors-bande obligatoire, CI complète, découpage App.tsx|Phase 2 stabilisée pour tester le flux dans le Worker|
|**Phase 4**|P1|Kit 24 mots (@scure/bip39), .vlkbackup, serveur de sauvegarde authentifié, rotation après vol (B-5), ancrage manifeste|Phase 1 (I-4, V-8) et Phase 2 (R-3) opérationnelles|
|**Différé (Gr. C)**|P3 / Backlog|Double Ratchet / pré-clés, expéditeur scellé, reprise sur coupure gros fichiers, post-quantique VLK4 (ML-KEM / ML-DSA)|Conservation de la table d’agilité C-9 ; attente de libs WASM auditées|

