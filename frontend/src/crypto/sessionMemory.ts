import type { IDBPDatabase } from 'idb';
import type { ProfilLocal } from './cryptoService';
import { getSodium } from './sodium';

export type KdfProfile = 'moderate' | 'interactive';

export interface SousClesSession {
  cleRacine: Uint8Array;
  cleVault: Uint8Array;
  cleIndex: Uint8Array;
  cleFiles: Uint8Array;
  cleManif: Uint8Array;
  kdfProfile: KdfProfile;
  kdfOpsLimit: number;
  kdfMemLimit: number;
  kdfDurationMs: number;
}

export interface StorageKdfDiagnostics {
  kdfProfile: KdfProfile;
  kdfOpsLimit: number;
  kdfMemLimit: number;
  kdfDurationMs: number;
  identityFormatVersion: 2;
}

let activeProfil: ProfilLocal | null = null;
let activeSubkeys: SousClesSession | null = null;
let activeSodiumInstance: Awaited<ReturnType<typeof getSodium>> | null = null;
const openDbHandles = new Set<IDBPDatabase<unknown>>();

export function registerOpenDatabase<Schema>(db: IDBPDatabase<Schema>): IDBPDatabase<Schema> {
  const genericHandle = db as unknown as IDBPDatabase<unknown>;
  openDbHandles.add(genericHandle);
  return db;
}

export function closeAllOpenDatabases(): void {
  for (const db of openDbHandles) {
    try {
      db.close();
    } catch {
      // Ignorer si la connexion est déjà fermée
    }
  }
  openDbHandles.clear();
}

export function setActiveSessionMaterial(
  profil: ProfilLocal,
  subkeys: SousClesSession,
  sodium: Awaited<ReturnType<typeof getSodium>>
): void {
  wipeActiveSessionBuffers();
  activeProfil = profil;
  activeSubkeys = subkeys;
  activeSodiumInstance = sodium;
}

export function getActiveVaultKey(): Uint8Array {
  if (!activeSubkeys || activeSubkeys.cleVault.length !== 32) {
    throw new Error('Session verrouillée : la clé du coffre n’est pas disponible en mémoire.');
  }
  return activeSubkeys.cleVault;
}

export function getActiveFilesKey(): Uint8Array {
  if (!activeSubkeys || activeSubkeys.cleFiles.length !== 32) {
    throw new Error('Session verrouillée : la clé de fichiers (VLKFILES) n’est pas disponible.');
  }
  return activeSubkeys.cleFiles;
}

export function getActiveManifKey(): Uint8Array {
  if (!activeSubkeys || activeSubkeys.cleManif.length !== 32) {
    throw new Error('Session verrouillée : la clé d’ancrage (VLKMANIF) n’est pas disponible.');
  }
  return activeSubkeys.cleManif;
}

export function getActiveProfil(): ProfilLocal | null {
  return activeProfil;
}

export function getActiveSubkeys(): SousClesSession | null {
  return activeSubkeys;
}

export function getActiveKdfDiagnostics(): StorageKdfDiagnostics | null {
  if (!activeSubkeys) return null;
  return {
    kdfProfile: activeSubkeys.kdfProfile,
    kdfOpsLimit: activeSubkeys.kdfOpsLimit,
    kdfMemLimit: activeSubkeys.kdfMemLimit,
    kdfDurationMs: activeSubkeys.kdfDurationMs,
    identityFormatVersion: 2
  };
}

function safeMemzero(bytes: Uint8Array | undefined): void {
  if (!bytes || bytes.byteLength === 0) return;
  try {
    if (activeSodiumInstance) {
      activeSodiumInstance.memzero(bytes);
      return;
    }
  } catch {
    // Repli vers effacement explicite
  }
  bytes.fill(0);
}

export function wipeActiveSessionBuffers(): void {
  if (activeProfil) {
    safeMemzero(activeProfil.clePriveeChiffrement);
    safeMemzero(activeProfil.clePriveeSignature);
    safeMemzero(activeProfil.clePriveeRevoquationSeed);
    activeProfil = null;
  }
  if (activeSubkeys) {
    safeMemzero(activeSubkeys.cleRacine);
    safeMemzero(activeSubkeys.cleVault);
    safeMemzero(activeSubkeys.cleIndex);
    safeMemzero(activeSubkeys.cleFiles);
    safeMemzero(activeSubkeys.cleManif);
    activeSubkeys = null;
  }
}

export function verrouillerSession(): void {
  wipeActiveSessionBuffers();
  closeAllOpenDatabases();
}
