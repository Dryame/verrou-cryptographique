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
    description: 'Seul votre destinataire peut consulter vos échanges.',
    icon: 'lock'
  },
  {
    id: 'zero-knowledge',
    number: '02',
    kicker: 'Appareil local',
    title: 'Confidentialité totale',
    description: 'Vos secrets d’accès restent protégés sur votre appareil.',
    icon: 'shield'
  },
  {
    id: 'signature-locale',
    number: '03',
    kicker: 'Intégrité vérifiée',
    title: 'Authenticité vérifiable',
    description: 'Chaque message et document partagé est authentifié.',
    icon: 'file'
  },
  {
    id: 'sovereignty',
    number: '04',
    kicker: 'Autonomie totale',
    title: 'Maîtrise complète',
    description: 'Code de vérification, coffre personnel et sauvegarde autonome.',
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
    label: 'Accès personnel conservé sur votre appareil',
    href: '#fonctionnalites',
    icon: 'key'
  },
  {
    id: 'sas-verification',
    label: 'Vérification mutuelle avec vos correspondants',
    href: '#comment-ca-marche',
    icon: 'shield'
  },
  {
    id: 'offline-recovery',
    label: 'Gestion autonome en cas de perte ou d’urgence',
    href: '#faq',
    icon: 'refresh'
  }
];

export const WORKFLOW_STEPS: readonly WorkflowStep[] = [
  {
    id: 'create-identity',
    number: '01',
    phase: 'Initialisation',
    title: 'Créez votre accès',
    description: 'Définissez votre identifiant et conservez votre code de secours.',
    outcome: 'Protection créée sur votre appareil',
    icon: 'key'
  },
  {
    id: 'exchange-cards',
    number: '02',
    phase: 'Vérification',
    title: 'Ajoutez vos contacts',
    description: 'Scannez un QR Code et confirmez le code de vérification.',
    outcome: 'Correspondant confirmé sans intermédiaire',
    icon: 'users'
  },
  {
    id: 'encrypt-archive',
    number: '03',
    phase: 'Protection',
    title: 'Protégez et archivez',
    description: 'Partagez vos messages et fichiers protégés en toute sérénité.',
    outcome: 'Envois scellés & coffre personnel',
    icon: 'lock'
  }
];

export const FAQ_ENTRIES: readonly FaqEntry[] = [
  {
    id: 'faq-public-key',
    number: '01',
    question: 'À quoi sert ma carte de contact ?',
    answer:
      'Vos contacts l’utilisent pour vous envoyer des éléments protégés que seul votre appareil peut ouvrir.',
    icon: 'lock'
  },
  {
    id: 'faq-private-keys',
    number: '02',
    question: 'Où sont conservés mes accès personnels ?',
    answer:
      'Uniquement sur votre appareil, protégés par votre phrase secrète.',
    icon: 'shield'
  },
  {
    id: 'faq-sovereignty',
    number: '03',
    question: 'Comment la confidentialité est-elle garantie ?',
    answer:
      'La protection et la lecture de vos données s’effectuent localement avant tout transfert.',
    icon: 'file'
  },
  {
    id: 'faq-revocation',
    number: '04',
    question: 'Que faire en cas de perte d’appareil ?',
    answer:
      'Rendez-vous dans les Paramètres de votre espace pour renouveler ou révoquer votre accès à l’aide de votre code d’urgence.',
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
  { label: 'Engagements de confidentialité', href: '#fonctionnalites' },
  { label: 'Guide utilisateur', href: '#comment-ca-marche' }
];
