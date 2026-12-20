# FASOLOCK — Souveraineté numérique

Application web progressive (**PWA**) de messagerie chiffrée de bout en bout et de coffre-fort local pour fichiers, conçue pour protéger vos échanges et vos documents directement sur votre appareil.

Aucune clé privée, aucun mot de passe et aucun contenu en clair ne quittent jamais le navigateur. Le serveur intégré agit uniquement comme **relais zéro connaissance** (Option A) : il transporte et met temporairement en file d’attente des enveloppes déjà chiffrées, sans jamais pouvoir les lire.

---

## Sommaire

1. [Architecture zéro connaissance (Option A)](#1-architecture-zéro-connaissance-option-a)
2. [Cryptographie et sécurité des données](#2-cryptographie-et-sécurité-des-données)
3. [Partage de clés publiques et vérification SAS](#3-partage-de-clés-publiques-et-vérification-sas)
4. [Politique de mot de passe](#4-politique-de-mot-de-passe)
5. [Relais temps réel intégré (WebSocket + HTTP)](#5-relais-temps-réel-intégré-websocket--http)
6. [Installation sur ordinateur et téléphone (PWA)](#6-installation-sur-ordinateur-et-téléphone-pwa)
7. [Critères complets de sécurité PWA et Web](#7-critères-complets-de-sécurité-pwa-et-web)
8. [Variables d’environnement](#8-variables-denvironnement)
9. [Démarrage local, tests et déploiement](#9-démarrage-local-tests-et-déploiement)

---

## 1. Architecture zéro connaissance (Option A)

Contrairement à une passerelle tierce (type API WhatsApp Business / Meta) qui impose des métadonnées externes, un compte entreprise et un transit par des serveurs tiers, **FASOLOCK intègre son propre relais temps réel zéro connaissance** directement sur le serveur Express (`server.ts`, port `3000`).

```text
  Appareil A (émetteur)                 Serveur FASOLOCK (relais aveugle)              Appareil B (destinataire)
  ---------------------                 ----------------------------------              -------------------------
  1. Message / fichier en clair
  2. Chiffrement local VLK3
     (X25519 + Ed25519 + XChaCha20)
  3. Envoi automatique  -------- WSS/HTTPS (enveloppe opaque) -------->
                                        4. File temporaire chiffrée
                                           - Auth défi/réponse Ed25519
                                           - Idempotence par msgId (32 hex)
                                           - Quotas, anti-spam & TTL 7 jours
                                        5. Push temps réel -------- WSS -------------> 6. Badge sur « Reçus »
                                                                                       7. Déchiffrement local + vérif.
                                                                                          signature & anti-rejeu
                                        8. Suppression immédiate <-- ACK signé ------- 9. Confirmation après ouverture
```

### Fonctionnement hors ligne ou hébergement statique
Si l’application est hébergée sans backend Node.js (par exemple sur GitHub Pages) ou lorsque le réseau est indisponible :
- Le relais passe silencieusement en mode `offline` sans bloquer le chiffrement ni le déchiffrement.
- Les boutons manuels **Copier**, **WhatsApp**, **Gmail**, **Partager** et **Télécharger `.vlk`** restent pleinement opérationnels.
- Dès que le destinataire ouvre FASOLOCK avec une connexion au relais, les messages en attente sont livrés automatiquement.

---

## 2. Cryptographie et sécurité des données

- **Format moderne `VLK3`** (binaire streamé par blocs et armure texte `VLK3:...`) :
  - Échange de clés **X25519**, signature détachée **Ed25519** liant explicitement l’empreinte de l’émetteur et celle du destinataire.
  - Chiffrement authentifié par flux **libsodium** (`secretstream_xchacha20poly1305`) exécuté dans un Web Worker dédié (`vlkWorkerClient.ts`) afin de ne pas bloquer l’interface.
  - Identifiant unique `msgId` (32 caractères hexadécimaux) et horodatage `ts` vérifiés localement pour bloquer tout **rejeu**.
- **Rétrocompatibilité `VLK2`** : lecture seule avec avertissement explicite invitant le correspondant à mettre à jour son application.
- **Coffre local chiffré** (`IndexedDB`) :
  - Stockage par chunks pour les fichiers volumineux (jusqu’à 256 Mo en local).
  - Les clés privées et le jeton de session du relais restent **exclusivement en mémoire vive (RAM)** et ne sont jamais inscrits dans `localStorage` ni `sessionStorage`.
- **Déverrouillage biométrique / Passkey** : prise en charge optionnelle via WebAuthn pour les navigateurs compatibles.
- **Sauvegarde et rotation d’identité** : code de récupération chiffré, révocation signée Ed25519 et support optionnel d’un registre public signé (`/api/v1/profils`, `/api/v1/annuaire/*`).

---

## 3. Partage de clés publiques et vérification SAS

Pour initier un échange chiffré en toute confiance :

1. Chaque utilisateur dispose d’une **carte publique** (`VERROU-CARTE:...`), d’un **QR code** et d’un **lien d’invitation** (`#invite=...` — le fragment `#` n’est jamais envoyé au serveur).
2. Un correspondant est ajouté via collage, scan QR ou lien d’invitation.
3. Avant le premier envoi vers un nouveau contact, l’utilisateur doit confirmer hors canal le **code de vérification SAS** à 4 groupes de 5 chiffres (ex. `12345 - 67890 - 11223 - 44556`) afin d’écarter toute attaque de l’homme du milieu (*MITM*).
4. Seuls les contacts confirmés bénéficient de la transmission automatique via le relais.

---

## 4. Politique de mot de passe

À la création de compte et lors d’une rotation d’identité, le mot de passe respecte la règle suivante (`src/utils/passwordPolicy.ts`) :

- **Longueur maximale : 8 caractères**
- **Au moins 1 lettre majuscule** (`A–Z`)
- **Au moins 1 chiffre** (`0–9`)
- **Au moins 1 caractère spécial** (ex. `!`, `@`, `#`, `$`, `%`, `*`, `?`, `&`, `_`, `-`…)

> **Recommandation de sécurité** : compte tenu de la limite de 8 caractères demandée, utilisez des combinaisons aléatoires non présentes dans le dictionnaire (mélangeant majuscules, minuscules, chiffres et symboles), conservez précieusement votre **code de récupération** hors ligne et évitez de réutiliser ce mot de passe ailleurs.

---

## 5. Relais temps réel intégré (WebSocket + HTTP)

### Endpoints exposés par `server.ts`

| Canal / Route | Rôle | Limite / Sécurité |
| :--- | :--- | :--- |
| `WS /ws/relay` | Connexion temps réel bidirectionnelle (push, `relay:send`, `relay:ack`, `relay:sync`, `ping`/`pong`) | Origine vérifiée (anti-CSWSH), auth Ed25519 obligatoire, payload max 6 Mo |
| `POST /api/relay/challenge` | Génère un nonce aléatoire à usage unique | Expire au bout de 60 s |
| `POST /api/relay/auth` | Vérifie la signature Ed25519 et délivre un jeton Bearer | Jeton 256 bits valable 2 h, stocké uniquement en RAM côté client |
| `POST /api/relay/logout` | Révoque immédiatement le jeton Bearer au verrouillage | Appelé automatiquement lors de la déconnexion / verrouillage |
| `GET /api/relay/envelopes` | Récupère les enveloppes chiffrées en attente | Authentification Bearer obligatoire |
| `POST /api/relay/envelopes` | Envoie une enveloppe ou un fichier binaire `VLK3` (jusqu’à 16 Mo brut) | Limite JSON `24mb` restreinte à cette route (`64kb` ailleurs), format `VLK3`/`VLK2` vérifié |
| `POST /api/relay/envelopes/:id/ack` | Confirme la réception et supprime définitivement l’enveloppe du relais | Vérifie que le demandeur est bien le destinataire |

### Protocole d’authentification défi/réponse Ed25519
Le client signe exactement la chaîne :

```text
VERROU-RELAY-AUTH-V1\n<empreinte_hex_64>\n<nonce_hex_64>\n<horodatage_unix_sec>
```

Le serveur vérifie :
- la validité de l’horodatage (±120 s),
- la consommation unique du nonce (anti-rejeu),
- la signature Ed25519,
- la correspondance stricte avec la clé publique de signature liée à cette empreinte (et au registre public si actif).

### Quotas, hygiène et limites connues (transparence métadonnées)
- **Quotas serveur** : 30 envois/minute par expéditeur, 50 enveloppes en attente par destinataire, taille automatique maximale **16 Mo** par fichier (au-delà, utiliser *Télécharger* / *Partager*), rétention maximale **7 jours** avec purge automatique toutes les 10 minutes.
- **Suppression après réception** : dès le déchiffrement local réussi (ou le retrait manuel), un `ACK` supprime immédiatement l’enveloppe côté serveur.
- **Noms de fichiers assainis** : suppression des chemins, caractères de contrôle et caractères bidi (anti-spoofing).
- **Métadonnées visibles par le relais** : bien que le contenu soit totalement illisible pour le serveur, le relais observe nécessairement l’empreinte expéditeur, l’empreinte destinataire, la taille, l’horodatage et (pour un fichier) son nom assaini.
- **Persistance disque optionnelle** : par défaut `.data/relay-queue.json` (permissions `0600`, écriture atomique par fichier temporaire + `rename`), configurable via `RELAY_STORE_PATH`, avec repli automatique en mémoire si le système de fichiers est en lecture seule.

---

## 6. Installation sur ordinateur et téléphone (PWA)

FASOLOCK est une **Progressive Web App (PWA)** complète avec mode autonome (`display: "standalone"`), cache hors ligne sélectif, raccourcis d’application, ouverture directe des fichiers `.vlk` et cible de partage mobile.

### Prérequis
- En production, l’application **doit être servie en HTTPS** (les navigateurs exigent HTTPS pour le Service Worker et l’installation PWA ; `http://localhost` reste autorisé en développement).

### Windows / macOS / Linux (Chrome, Edge, Brave)
1. Ouvrez FASOLOCK dans Chrome, Edge ou Brave.
2. Cliquez sur le bouton **Installer** dans l’en-tête de la page d’accueil (ou dans **Paramètres → Application**), ou utilisez l’icône d’installation dans la barre d’adresse.
3. Confirmez **Installer**.
4. Une fois installée :
   - FASOLOCK s’ouvre dans sa propre fenêtre sans barre de navigation.
   - Clic droit sur l’icône → **Raccourcis rapides** : *Écrire*, *Reçus*, *Contacts*, *Coffre*.
   - Les fichiers **`.vlk`** peuvent être associés à FASOLOCK (`file_handlers`) pour s’ouvrir directement dans l’application.

### Android (Chrome, Edge, Brave)
1. Ouvrez FASOLOCK dans Chrome (ou Edge/Brave).
2. Touchez **Installer** en haut de l’accueil (ou menu `⋮` → **Installer l’application** / **Ajouter à l’écran d’accueil**).
3. Validez : l’icône adaptative (`maskable`) apparaît sur l’écran d’accueil.
4. **Partage natif (`share_target`)** : depuis une autre application Android, vous pouvez partager un message `VLK3:...`, une carte `VERROU-CARTE:...` ou un lien d’invitation directement vers FASOLOCK.

### iPhone / iPad (iOS / iPadOS Safari)
1. Ouvrez FASOLOCK **dans Safari** (important : Safari est requis pour installer une PWA sur iOS).
2. Touchez le bouton **Partager** (carré avec flèche vers le haut).
3. Faites défiler et choisissez **Sur l’écran d’accueil**.
4. Touchez **Ajouter**.
   - FASOLOCK utilise une icône `apple-touch-icon.png` (180×180 PNG), le titre `FASOLOCK` et un thème sombre cohérent dans la barre de statut.
   - Note : sur iOS, Apple ne prend pas en charge l’événement `beforeinstallprompt` ni `file_handlers` ; le bouton **Installer** affiche donc automatiquement un guide visuel dédié à Safari.

### Mises à jour et fonctionnement hors ligne
- Le Service Worker (`registerType: 'autoUpdate'`) met automatiquement à jour les ressources statiques tout en nettoyant les anciens caches (`cleanupOutdatedCaches: true`).
- L’indicateur hors ligne informe discrètement de l’état du réseau ; l’ouverture du coffre local et le chiffrement/déchiffrement restent disponibles sans Internet.

---

## 7. Critères complets de sécurité PWA et Web

| Critère | Implémentation dans FASOLOCK |
| :--- | :--- |
| **Transport chiffré (HTTPS / WSS)** | En-tête `Strict-Transport-Security: max-age=31536000; includeSubDomains` en production (`server.ts`). WebSocket sécurisé `wss://` en HTTPS. |
| **Content Security Policy (CSP) stricte** | Générée centralement dans `src/security/csp.ts` (en-tête HTTP en production + balise `<meta>` injectée au build) : `script-src 'self' 'wasm-unsafe-eval'`, `worker-src 'self'`, `object-src 'none'`, `base-uri 'none'`, `form-action 'none'`, `manifest-src 'self'`, `frame-ancestors 'none'`, `connect-src` restreint à `'self'` et à l’origine API/`wss://` explicite (sans wildcard `ws:`/`wss:` en production). |
| **Trusted Types** | `require-trusted-types-for 'script'; trusted-types fasolock default` pour neutraliser les injections DOM-XSS. |
| **En-têtes de sécurité HTTP** | `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy: geolocation=(), microphone=(), camera=(self)`, `Cross-Origin-Opener-Policy: same-origin`. |
| **Isolation des routes du Service Worker** | `navigateFallbackDenylist: [/^\/api\//, /^\/ws\//]` dans Workbox : le cache PWA n’intercepte ni ne stocke **jamais** les réponses d’API, d’authentification ou de WebSocket. |
| **Protection contre le CSWSH** | Validation stricte de l’en-tête `Origin` contre `x-forwarded-host` / `host` lors du handshake WebSocket `/ws/relay`. |
| **Secrets uniquement en RAM** | Aucune clé privée ni aucun jeton Bearer du relais n’est persisté dans `localStorage`, `sessionStorage` ou un cache Workbox. Révocation explicite via `/api/relay/logout` au verrouillage. |
| **Validation stricte des entrées & tailles** | Limite JSON globale `64kb`, limite étendue `24mb` restreinte à `POST /api/relay/envelopes`, vérification regex hexadécimale (`32`/`64`/`128`), validation du format `VLK3`/`VLK2`, assainissement des noms de fichiers et des URL. |
| **Anti-rejeu et idempotence** | Nonces d’authentification à usage unique (60 s), horodatage signé (±120 s), `msgId` idempotent côté relais et base locale anti-rejeu côté client (`vaultDatabaseV2.ts`). |
| **Icônes et manifeste conformes** | Manifeste complet (`id`, `lang`, `dir`, `categories`, `start_url`, `scope`, `display: "standalone"`), icônes séparées `purpose: "any"` (`192×192`, `512×512`) et `purpose: "maskable"` (`512×512`), `apple-touch-icon.png` (`180×180`), `favicon.svg`. |
| **Stockage serveur durci** | File chiffrée optionnelle écrite atomiquement en mode `0600` dans un dossier `0700`, contenant exclusivement du texte chiffré opaque. |
| **Zéro dépendance de police ou CDN externe** | Polices (`Manrope`, `Sora`, `JetBrains Mono`) et modules WebAssembly (`libsodium`) intégralement auto-hébergés. |

---

## 8. Variables d’environnement

Copiez `.env.example` vers `.env` selon votre déploiement (ne commitez **jamais** de secret réel) :

| Variable | Rôle |
| :--- | :--- |
| `PORT` | Port d’écoute du serveur Express / WebSocket (défaut : `3000`). |
| `NODE_ENV` | `production` active les en-têtes stricts (CSP bloquante, HSTS, `X-Frame-Options`, `COOP`) et sert `dist/`. |
| `RELAY_STORE_PATH` | Chemin optionnel du fichier JSON de file d’attente chiffrée (défaut : `.data/relay-queue.json`). |
| `VITE_BASE_PATH` | Chemin de base pour un déploiement en sous-dossier (ex. `/verrou-cryptographique/`). Utilisé aussi par `start_url`, `scope`, `shortcuts`, `share_target` et `file_handlers`. |
| `VITE_API_BASE_URL` | Optionnel. URL externe du serveur API/relais si le frontend est hébergé séparément (laisser vide pour le même domaine). |
| `VITE_REGISTRY_PUBKEY_HEX` | Optionnel. Clé publique Ed25519 épinglée (64 hex) d’un registre d’identités externe. |
| `REGISTRY_SIGNING_SEED_HEX` | Optionnel. Graine privée Ed25519 côté serveur pour signer le registre (ne jamais exposer en `VITE_*`). |

> Si `VITE_API_BASE_URL` ou `VITE_REGISTRY_PUBKEY_HEX` ne sont pas renseignées (ou contiennent des valeurs d’exemple), la création de compte local fonctionne immédiatement sans erreur.

---

## 9. Démarrage local, tests et déploiement

### Développement (frontend + relais temps réel)
```bash
npm install
npm run dev
```
Le serveur écoute sur `http://0.0.0.0:3000` (application React + API `/api/*` + WebSocket `/ws/relay`).

### Vérifications et tests
```bash
npm run lint    # Vérification TypeScript (tsc --noEmit)
npm test        # Tests cryptographiques et de sécurité (Vitest)
npm run build   # Build de production Vite + Service Worker PWA (dist/)
```

### Déploiement de production (Node.js + HTTPS)
```bash
npm run build
NODE_ENV=production npm start
```
Derrière un reverse proxy TLS (Nginx, Caddy, Traefik, Cloud Run, Render, Fly.io…) :
1. Activez **HTTPS** avec un certificat valide (indispensable pour la PWA et HSTS).
2. Activez le **relayage des headers WebSocket** (`Upgrade`, `Connection: upgrade`, `Host`, `X-Forwarded-Host`, `Origin`) pour la route `/ws/relay`.
3. Configurez un volume persistant si vous souhaitez conserver les enveloppes en attente entre deux redémarrages (`RELAY_STORE_PATH`).

---

## Licence

Projet maintenu dans le cadre de **FASOLOCK — Souveraineté numérique**. Voir `LICENSE` et `SECURITY.md` dans le dépôt principal pour plus de détails.
