export type SettingsSectionId =
  | 'profil'
  | 'securite'
  | 'preferences'
  | 'stockage';

export type ShareChannelPreference = 'whatsapp' | 'gmail' | 'copy';

export type WorkspaceWallpaperId =
  | 'classic'
  | 'algos'
  | 'mint'
  | 'sand'
  | 'slate'
  | 'forest'
  | 'dots'
  | 'custom';

export interface WorkspaceWallpaperPreset {
  id: Exclude<WorkspaceWallpaperId, 'custom'>;
  label: string;
}

export const WORKSPACE_WALLPAPERS: readonly WorkspaceWallpaperPreset[] = [
  { id: 'classic', label: 'Clair' },
  { id: 'algos', label: 'Algos' },
  { id: 'mint', label: 'Menthe' },
  { id: 'sand', label: 'Sable' },
  { id: 'slate', label: 'Ardoise' },
  { id: 'dots', label: 'Motif' },
  { id: 'forest', label: 'Forêt' }
];

const VALID_WALLPAPER_IDS: ReadonlySet<string> = new Set([
  'classic',
  'algos',
  'mint',
  'sand',
  'slate',
  'forest',
  'dots',
  'custom'
]);

export interface WorkspaceUserSettings {
  autoArchiveOnDecrypt: boolean;
  autoArchiveOnEncrypt: boolean;
  openPreviewAutomatically: boolean;
  revealCipherByDefault: boolean;
  autoLockMinutes: 0 | 5 | 15 | 30;
  autoLockOnHidden: boolean;
  clipboardAutoClearSeconds: 0 | 30 | 45 | 90;
  onboardingDismissed: boolean;
  defaultShareChannel: ShareChannelPreference;
  securityNotifications: boolean;
  compactLists: boolean;
  displayName: string;
  blockedContactFingerprints: string[];
  chatWallpaper: WorkspaceWallpaperId;
  customWallpaperDataUrl: string;
}

export const DEFAULT_WORKSPACE_SETTINGS: WorkspaceUserSettings = {
  autoArchiveOnDecrypt: true,
  autoArchiveOnEncrypt: true,
  openPreviewAutomatically: true,
  revealCipherByDefault: false,
  autoLockMinutes: 15,
  autoLockOnHidden: true,
  clipboardAutoClearSeconds: 45,
  onboardingDismissed: false,
  defaultShareChannel: 'whatsapp',
  securityNotifications: true,
  compactLists: false,
  displayName: '',
  blockedContactFingerprints: [],
  chatWallpaper: 'classic',
  customWallpaperDataUrl: ''
};

const SETTINGS_STORAGE_PREFIX = 'fasolock_workspace_settings_v1_';

export function loadWorkspaceSettings(identityFingerprint?: string): WorkspaceUserSettings {
  if (!identityFingerprint) {
    return { ...DEFAULT_WORKSPACE_SETTINGS };
  }
  try {
    const raw = window.localStorage.getItem(`${SETTINGS_STORAGE_PREFIX}${identityFingerprint}`);
    if (!raw) {
      return { ...DEFAULT_WORKSPACE_SETTINGS };
    }
    const parsed = JSON.parse(raw) as Partial<WorkspaceUserSettings> | null;
    if (!parsed || typeof parsed !== 'object') {
      return { ...DEFAULT_WORKSPACE_SETTINGS };
    }
    const customWallpaperDataUrl =
      typeof parsed.customWallpaperDataUrl === 'string' &&
      parsed.customWallpaperDataUrl.startsWith('data:image/')
        ? parsed.customWallpaperDataUrl
        : '';
    const rawWallpaper =
      typeof parsed.chatWallpaper === 'string' && VALID_WALLPAPER_IDS.has(parsed.chatWallpaper)
        ? (parsed.chatWallpaper as WorkspaceWallpaperId)
        : DEFAULT_WORKSPACE_SETTINGS.chatWallpaper;
    const chatWallpaper =
      rawWallpaper === 'custom' && !customWallpaperDataUrl ? 'classic' : rawWallpaper;

    return {
      autoArchiveOnDecrypt:
        typeof parsed.autoArchiveOnDecrypt === 'boolean'
          ? parsed.autoArchiveOnDecrypt
          : DEFAULT_WORKSPACE_SETTINGS.autoArchiveOnDecrypt,
      autoArchiveOnEncrypt:
        typeof parsed.autoArchiveOnEncrypt === 'boolean'
          ? parsed.autoArchiveOnEncrypt
          : DEFAULT_WORKSPACE_SETTINGS.autoArchiveOnEncrypt,
      openPreviewAutomatically:
        typeof parsed.openPreviewAutomatically === 'boolean'
          ? parsed.openPreviewAutomatically
          : DEFAULT_WORKSPACE_SETTINGS.openPreviewAutomatically,
      revealCipherByDefault:
        typeof parsed.revealCipherByDefault === 'boolean'
          ? parsed.revealCipherByDefault
          : DEFAULT_WORKSPACE_SETTINGS.revealCipherByDefault,
      autoLockMinutes:
        parsed.autoLockMinutes === 0 ||
        parsed.autoLockMinutes === 5 ||
        parsed.autoLockMinutes === 15 ||
        parsed.autoLockMinutes === 30
          ? parsed.autoLockMinutes
          : DEFAULT_WORKSPACE_SETTINGS.autoLockMinutes,
      autoLockOnHidden:
        typeof parsed.autoLockOnHidden === 'boolean'
          ? parsed.autoLockOnHidden
          : DEFAULT_WORKSPACE_SETTINGS.autoLockOnHidden,
      clipboardAutoClearSeconds:
        parsed.clipboardAutoClearSeconds === 0 ||
        parsed.clipboardAutoClearSeconds === 30 ||
        parsed.clipboardAutoClearSeconds === 45 ||
        parsed.clipboardAutoClearSeconds === 90
          ? parsed.clipboardAutoClearSeconds
          : DEFAULT_WORKSPACE_SETTINGS.clipboardAutoClearSeconds,
      onboardingDismissed:
        typeof parsed.onboardingDismissed === 'boolean'
          ? parsed.onboardingDismissed
          : DEFAULT_WORKSPACE_SETTINGS.onboardingDismissed,
      defaultShareChannel:
        parsed.defaultShareChannel === 'whatsapp' ||
        parsed.defaultShareChannel === 'gmail' ||
        parsed.defaultShareChannel === 'copy'
          ? parsed.defaultShareChannel
          : DEFAULT_WORKSPACE_SETTINGS.defaultShareChannel,
      securityNotifications:
        typeof parsed.securityNotifications === 'boolean'
          ? parsed.securityNotifications
          : DEFAULT_WORKSPACE_SETTINGS.securityNotifications,
      compactLists:
        typeof parsed.compactLists === 'boolean'
          ? parsed.compactLists
          : DEFAULT_WORKSPACE_SETTINGS.compactLists,
      displayName: typeof parsed.displayName === 'string' ? parsed.displayName : '',
      blockedContactFingerprints: Array.isArray(parsed.blockedContactFingerprints)
        ? parsed.blockedContactFingerprints.filter((item): item is string => typeof item === 'string')
        : [],
      chatWallpaper,
      customWallpaperDataUrl
    };
  } catch {
    return { ...DEFAULT_WORKSPACE_SETTINGS };
  }
}

export function saveWorkspaceSettings(
  identityFingerprint: string,
  settings: WorkspaceUserSettings
): void {
  try {
    window.localStorage.setItem(
      `${SETTINGS_STORAGE_PREFIX}${identityFingerprint}`,
      JSON.stringify(settings)
    );
  } catch {
    // Ignore storage quota / private browsing errors
  }
}
