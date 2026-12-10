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
  actionLabel?: string;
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
    title: 'Chiffrement de bout en bout',
    description: 'Seul votre destinataire peut déchiffrer vos échanges.',
    icon: 'lock'
  },
  {
    id: 'zero-knowledge',
    number: '02',
    kicker: 'Clés locales',
    title: 'Zéro connaissance serveur',
    description: 'Vos clés restent chiffrées sur votre appareil.',
    icon: 'shield'
  },
  {
    id: 'signature-locale',
    number: '03',
    kicker: 'Intégrité vérifiée',
    title: 'Authenticité vérifiable',
    description: 'Chaque message et fichier (.vlk) est authentifié.',
    icon: 'file'
  },
  {
    id: 'sovereignty',
    number: '04',
    kicker: 'Autonomie totale',
    title: 'Souveraineté locale',
    description: 'Code SAS, coffre local et révocation hors ligne.',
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
    label: 'Clés privées conservées sur votre appareil',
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
    label: 'Révocation autonome hors ligne',
    href: '#faq',
    icon: 'refresh'
  }
];

export const WORKFLOW_STEPS: readonly WorkflowStep[] = [
  {
    id: 'create-identity',
    number: '01',
    phase: 'Initialisation',
    title: 'Créez votre identité',
    description: 'Définissez votre accès et conservez votre code de secours.',
    outcome: 'Clés générées sur votre appareil',
    icon: 'key'
  },
  {
    id: 'exchange-cards',
    number: '02',
    phase: 'Vérification',
    title: 'Ajoutez vos contacts',
    description: 'Scannez un QR Code et confirmez le code SAS.',
    outcome: 'Identité vérifiée sans tiers',
    icon: 'users'
  },
  {
    id: 'encrypt-archive',
    number: '03',
    phase: 'Protection',
    title: 'Chiffrez et archivez',
    description: 'Partagez vos messages ou fichiers scellés (.vlk).',
    outcome: 'Conteneurs .vlk & coffre local',
    icon: 'lock'
  }
];

export const FAQ_ENTRIES: readonly FaqEntry[] = [
  {
    id: 'faq-public-key',
    number: '01',
    question: 'À quoi sert ma clé publique ?',
    answer:
      'Vos contacts l’utilisent pour chiffrer un envoi. Seule votre clé privée locale peut le déchiffrer.',
    icon: 'lock'
  },
  {
    id: 'faq-private-keys',
    number: '02',
    question: 'Où sont stockées mes clés privées ?',
    answer:
      'Uniquement sur votre appareil, protégées par votre phrase secrète.',
    icon: 'shield'
  },
  {
    id: 'faq-sovereignty',
    number: '03',
    question: 'Comment la confidentialité est-elle garantie ?',
    answer:
      'Le chiffrement, la signature et le déchiffrement s’exécutent localement sans serveur tiers.',
    icon: 'file'
  },
  {
    id: 'faq-revocation',
    number: '04',
    question: 'Comment révoquer une clé perdue ?',
    answer:
      'Utilisez votre code de récupération hors ligne pour invalider l’ancienne identité.',
    icon: 'key',
    actionLabel: 'Révoquer une identité'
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
    value: '0022605818959',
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
  { label: 'Principes de sécurité', href: '#fonctionnalites' },
  { label: 'Guide utilisateur', href: '#comment-ca-marche' }
];
