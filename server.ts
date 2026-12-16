import express from 'express';
import type { Request, Response, NextFunction } from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import _sodium from 'libsodium-wrappers-sumo';
import { buildContentSecurityPolicy } from './src/security/csp';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

interface RegistryRecord {
  prenom: string;
  selDerivationHex: string;
  argon2Memoire: number;
  argon2Iterations: number;
  empreinte: string;
  clePubChiffrement: Uint8Array;
  clePubSignature: Uint8Array;
  clePubRevoquation: Uint8Array;
  statut: 'active' | 'revoquee';
  dateCreation: string;
}

const registry = new Map<string, RegistryRecord>();

function isValidHex(value: unknown, expectedLength: number): value is string {
  return typeof value === 'string' && value.length === expectedLength && /^[0-9a-f]+$/i.test(value);
}

async function createApp() {
  await _sodium.ready;
  const sodium = _sodium;
  const isProduction = process.env.NODE_ENV === 'production';
  const strictProdCsp = buildContentSecurityPolicy({
    apiBaseUrl: process.env.VITE_API_BASE_URL,
    includeFrameAncestors: true,
  });
  const devReportOnlyCsp = buildContentSecurityPolicy({
    apiBaseUrl: process.env.VITE_API_BASE_URL,
    includeFrameAncestors: false,
    allowDevInline: false,
  });

  const app = express();
  app.use(express.json({ limit: '64kb' }));

  app.use((_req: Request, res: Response, next: NextFunction) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'geolocation=(), microphone=(), camera=(self)');
    if (isProduction) {
      res.setHeader('X-Frame-Options', 'DENY');
      res.setHeader('Content-Security-Policy', strictProdCsp);
      res.setHeader('Cross-Origin-Opener-Policy', 'same-origin');
    } else {
      res.setHeader('Content-Security-Policy-Report-Only', devReportOnlyCsp);
    }
    next();
  });

  app.post('/api/v1/profils', (req: Request, res: Response) => {
    const body = req.body ?? {};
    const {
      prenom,
      sel_derivation_hex,
      cle_pub_chiffrement_hex,
      cle_pub_signature_hex,
      cle_pub_revoquation_hex,
      empreinte,
      signature_enregistrement_hex,
      argon2_memoire = 65536,
      argon2_iterations = 3,
    } = body;

    if (typeof prenom !== 'string' || prenom.trim().length < 1 || prenom.length > 50) {
      res.status(400).json({ detail: 'Prénom invalide.' });
      return;
    }

    if (
      typeof sel_derivation_hex !== 'string' ||
      sel_derivation_hex.length < 32 ||
      sel_derivation_hex.length > 64 ||
      !/^[0-9a-f]+$/i.test(sel_derivation_hex) ||
      !isValidHex(cle_pub_chiffrement_hex, 64) ||
      !isValidHex(cle_pub_signature_hex, 64) ||
      !isValidHex(cle_pub_revoquation_hex, 64) ||
      !isValidHex(empreinte, 64) ||
      !isValidHex(signature_enregistrement_hex, 128)
    ) {
      res.status(400).json({ detail: 'Format hexadécimal invalide.' });
      return;
    }

    const normalizedEmpreinte = empreinte.toLowerCase();
    const cleChiffBytes = sodium.from_hex(cle_pub_chiffrement_hex);
    const cleSigBytes = sodium.from_hex(cle_pub_signature_hex);
    const cleRevocationBytes = sodium.from_hex(cle_pub_revoquation_hex);
    const signatureBytes = sodium.from_hex(signature_enregistrement_hex);

    const combined = new Uint8Array(cleChiffBytes.length + cleSigBytes.length);
    combined.set(cleChiffBytes);
    combined.set(cleSigBytes, cleChiffBytes.length);
    const empreinteCalculee = sodium.to_hex(sodium.crypto_generichash(32, combined, null));

    if (!sodium.memcmp(sodium.from_hex(empreinteCalculee), sodium.from_hex(normalizedEmpreinte))) {
      res.status(400).json({ detail: "L'empreinte ne correspond pas aux clés publiques." });
      return;
    }

    const message = sodium.from_string(
      `VERROU-REGISTER-V1\n${normalizedEmpreinte}\n${cle_pub_revoquation_hex.toLowerCase()}`
    );

    const validSignature = sodium.crypto_sign_verify_detached(signatureBytes, message, cleSigBytes);
    if (!validSignature) {
      res.status(401).json({ detail: 'La preuve de possession de la clé de signature est invalide.' });
      return;
    }

    const existing = registry.get(normalizedEmpreinte);
    if (existing) {
      if (
        !sodium.memcmp(existing.clePubChiffrement, cleChiffBytes) ||
        !sodium.memcmp(existing.clePubSignature, cleSigBytes)
      ) {
        res.status(409).json({ detail: 'Cette empreinte est déjà associée à d’autres clés.' });
        return;
      }

      res.json({
        prenom: existing.prenom,
        empreinte: existing.empreinte,
        cle_pub_chiffrement_hex: sodium.to_hex(existing.clePubChiffrement),
        cle_pub_signature_hex: sodium.to_hex(existing.clePubSignature),
        statut: existing.statut,
      });
      return;
    }

    const record: RegistryRecord = {
      prenom: prenom.trim(),
      selDerivationHex: sel_derivation_hex,
      argon2Memoire: typeof argon2_memoire === 'number' ? argon2_memoire : 65536,
      argon2Iterations: typeof argon2_iterations === 'number' ? argon2_iterations : 3,
      empreinte: normalizedEmpreinte,
      clePubChiffrement: cleChiffBytes,
      clePubSignature: cleSigBytes,
      clePubRevoquation: cleRevocationBytes,
      statut: 'active',
      dateCreation: new Date().toISOString(),
    };

    registry.set(normalizedEmpreinte, record);

    res.json({
      prenom: record.prenom,
      empreinte: record.empreinte,
      cle_pub_chiffrement_hex: sodium.to_hex(record.clePubChiffrement),
      cle_pub_signature_hex: sodium.to_hex(record.clePubSignature),
      statut: record.statut,
    });
  });

  app.get('/api/v1/annuaire/:empreinte', (req: Request, res: Response) => {
    const rawEmpreinte = String(req.params.empreinte || '').toLowerCase();
    const record = registry.get(rawEmpreinte);
    if (!record) {
      res.status(404).json({ detail: 'Profil introuvable.' });
      return;
    }

    res.json({
      prenom: record.prenom,
      empreinte: record.empreinte,
      cle_pub_chiffrement_hex: sodium.to_hex(record.clePubChiffrement),
      cle_pub_signature_hex: sodium.to_hex(record.clePubSignature),
      statut: record.statut,
    });
  });

  app.post('/api/v1/annuaire/:empreinte/revoquer', (req: Request, res: Response) => {
    const rawEmpreinte = String(req.params.empreinte || '').toLowerCase();
    const signatureHex = req.body?.signature_hex;

    if (!isValidHex(signatureHex, 128)) {
      res.status(400).json({ detail: 'Signature hexadécimale invalide.' });
      return;
    }

    const record = registry.get(rawEmpreinte);
    if (!record) {
      res.status(404).json({ detail: 'Profil introuvable.' });
      return;
    }

    if (record.statut === 'revoquee') {
      res.status(400).json({ detail: 'Cette identité est déjà révoquée.' });
      return;
    }

    const message = sodium.from_string(`VERROU-REVOKE-V1\n${rawEmpreinte}`);
    const signatureBytes = sodium.from_hex(signatureHex);
    const valid = sodium.crypto_sign_verify_detached(signatureBytes, message, record.clePubRevoquation);
    if (!valid) {
      res.status(401).json({ detail: 'Signature de révocation invalide.' });
      return;
    }

    record.statut = 'revoquee';
    res.json({ message: 'Identité révoquée avec succès.', statut: record.statut });
  });

  if (process.env.NODE_ENV === 'production') {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  const port = Number(process.env.PORT) || 3000;
  app.listen(port, '0.0.0.0', () => {
    console.log(`Server listening on http://0.0.0.0:${port}`);
  });
}

createApp().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
