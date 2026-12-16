export function publicAsset(path: string): string {
  const rawBase = import.meta.env.BASE_URL || '/';
  const normalizedBase =
    rawBase.startsWith('/') || rawBase.startsWith('http') || rawBase.startsWith('./')
      ? rawBase
      : `/${rawBase}`;
  return `${normalizedBase.replace(/\/+$/, '')}/${path.replace(/^\/+/, '')}`;
}

export type PillarIconKey = 'lock' | 'shield' | 'file' | 'zap' | 'users' | 'key';

export interface CryptoPillar {
  id: string;
  number: string;
  kicker: string;
  title: string;
  description: string;
  icon: Extract<PillarIconKey, 'lock' | 'shield' | 'file' | 'zap'>;
}

export interface WorkflowStep {
  id: string;
  number: string;
  phase: string;
  title: string;
  description: string;
  outcome: string;
  icon: Extract<PillarIconKey, 'key' | 'users' | 'lock'>;
}

export interface FaqEntry {
  id: string;
  number: string;
  question: string;
  answer: string;
  icon: Extract<PillarIconKey, 'lock' | 'shield' | 'file' | 'key'>;
}

export interface ContactChannel {
  id: string;
  label: string;
  value: string;
  href?: string;
  icon: 'map' | 'phone' | 'mail';
}

export interface FooterLink {
  label: string;
  href: string;
}

export const CONTACT_SUPPORT_EMAIL = 'yameogoid.99@gmail.com';

export const CRYPTO_PILLARS: readonly CryptoPillar[] = [
  {
    id: 'e2ee',
    number: '01',
    kicker: 'Bout en bout',
    title: 'Protection intégrale',
    description: 'Seul votre destinataire lit vos échanges.',
    icon: 'lock'
  },
  {
    id: 'zero-knowledge',
    number: '02',
    kicker: 'Hors ligne',
    title: 'Clés locales',
    description: 'Vos accès restent uniquement sur votre appareil.',
    icon: 'shield'
  },
  {
    id: 'signature-locale',
    number: '03',
    kicker: 'Authenticité',
    title: 'Émetteur vérifié',
    description: 'Chaque message et fichier est authentifié.',
    icon: 'file'
  },
  {
    id: 'sovereignty',
    number: '04',
    kicker: 'Autonomie',
    title: 'Maîtrise totale',
    description: 'Code SAS, coffre local et kit 24 mots.',
    icon: 'zap'
  }
];

export interface SovereigntyHighlight {
  id: string;
  label: string;
  href: string;
  icon: 'key' | 'shield' | 'refresh';
}

export const SOVEREIGNTY_HIGHLIGHTS: readonly SovereigntyHighlight[] = [
  {
    id: 'local-keys',
    label: 'Clés conservées sur votre appareil',
    href: '#fonctionnalites',
    icon: 'key'
  },
  {
    id: 'sas-verification',
    label: 'Vérification mutuelle par code SAS',
    href: '#comment-ca-marche',
    icon: 'shield'
  },
  {
    id: 'offline-recovery',
    label: 'Récupération et révocation autonomes',
    href: '#faq',
    icon: 'refresh'
  }
];

export const WORKFLOW_STEPS: readonly WorkflowStep[] = [
  {
    id: 'create-identity',
    number: '01',
    phase: 'Accès',
    title: 'Créez votre profil',
    description: 'Définissez votre accès et sauvegardez vos 24 mots.',
    outcome: 'Coffre prêt en local',
    icon: 'key'
  },
  {
    id: 'exchange-cards',
    number: '02',
    phase: 'Contacts',
    title: 'Vérifiez vos proches',
    description: 'Scannez un QR Code et validez le code SAS.',
    outcome: 'Identité confirmée',
    icon: 'users'
  },
  {
    id: 'encrypt-archive',
    number: '03',
    phase: 'Échanges',
    title: 'Chiffrez et archivez',
    description: 'Protégez vos messages et documents en un geste.',
    outcome: 'Envois scellés & coffre',
    icon: 'lock'
  }
];

export const FAQ_ENTRIES: readonly FaqEntry[] = [
  {
    id: 'faq-public-key',
    number: '01',
    question: 'À quoi sert ma carte de contact ?',
    answer:
      'Elle permet à vos contacts de vous envoyer des éléments lisibles uniquement sur votre appareil.',
    icon: 'lock'
  },
  {
    id: 'faq-private-keys',
    number: '02',
    question: 'Où sont conservées mes clés ?',
    answer:
      'Exclusivement sur votre appareil, verrouillées par votre phrase secrète.',
    icon: 'shield'
  },
  {
    id: 'faq-sovereignty',
    number: '03',
    question: 'Comment la confidentialité est-elle garantie ?',
    answer:
      'Le chiffrement et le déchiffrement s’exécutent localement avant tout envoi.',
    icon: 'file'
  },
  {
    id: 'faq-revocation',
    number: '04',
    question: 'Que faire en cas de perte d’appareil ?',
    answer:
      'Utilisez votre kit 24 mots ou votre code de révocation dans Paramètres > Sécurité.',
    icon: 'key'
  }
];

export const CONTACT_CHANNELS: readonly ContactChannel[] = [
  {
    id: 'address',
    label: 'Adresse',
    value: 'Ouagadougou, Burkina Faso',
    icon: 'map'
  },
  {
    id: 'phone',
    label: 'Téléphone',
    value: '+226 05 81 89 59',
    href: 'tel:0022605818959',
    icon: 'phone'
  },
  {
    id: 'email',
    label: 'Email',
    value: CONTACT_SUPPORT_EMAIL,
    href: `mailto:${CONTACT_SUPPORT_EMAIL}`,
    icon: 'mail'
  }
];

export const CONTACT_INFO = {
  address: 'Ouagadougou, Burkina Faso',
  phoneDisplay: '+226 05 81 89 59',
  phoneHref: 'tel:0022605818959',
  email: CONTACT_SUPPORT_EMAIL,
  emailHref: `mailto:${CONTACT_SUPPORT_EMAIL}`
} as const;

export const FOOTER_RESOURCE_LINKS: readonly FooterLink[] = [
  { label: 'Garanties', href: '#fonctionnalites' },
  { label: 'Fonctionnement', href: '#comment-ca-marche' }
];
