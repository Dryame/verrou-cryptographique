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
  icon: 'map' | 'phone' | 'mail' | 'linkedin';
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
    description:
      'Seul le destinataire muni de sa clé privée locale peut déchiffrer vos messages.',
    icon: 'lock'
  },
  {
    id: 'zero-knowledge',
    number: '02',
    kicker: 'Clés locales',
    title: 'Zéro connaissance serveur',
    description:
      'Vos clés privées restent générées et chiffrées exclusivement sur votre appareil.',
    icon: 'shield'
  },
  {
    id: 'signature-locale',
    number: '03',
    kicker: 'Intégrité vérifiée',
    title: 'Intégrité et authenticité vérifiables',
    description:
      'Chaque message et fichier (.vlk) est authentifié avant toute ouverture.',
    icon: 'file'
  },
  {
    id: 'sovereignty',
    number: '04',
    kicker: 'Autonomie totale',
    title: 'Souveraineté locale',
    description:
      'Vérification SAS, coffre d’archives locales et révocation hors ligne immédiate.',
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
    label: 'Génération et stockage local des clés privées',
    href: '#fonctionnalites',
    icon: 'key'
  },
  {
    id: 'sas-verification',
    label: 'Vérification d’identité par code SAS et empreinte publique',
    href: '#comment-ca-marche',
    icon: 'shield'
  },
  {
    id: 'offline-recovery',
    label: 'Révocation autonome grâce au code de récupération hors ligne',
    href: '#faq',
    icon: 'refresh'
  }
];

export const WORKFLOW_STEPS: readonly WorkflowStep[] = [
  {
    id: 'create-identity',
    number: '01',
    phase: 'Initialisation',
    title: 'Créez votre identité locale',
    description:
      'Choisissez un nom d’utilisateur et une phrase secrète. Conservez votre code de récupération hors ligne en lieu sûr.',
    outcome: 'Clés générées localement sur votre appareil',
    icon: 'key'
  },
  {
    id: 'exchange-cards',
    number: '02',
    phase: 'Vérification',
    title: 'Échangez vos cartes publiques',
    description:
      'Ajoutez vos contacts via leur carte VERROU et vérifiez le code SAS afin d’écarter toute usurpation.',
    outcome: 'Authentification mutuelle par code SAS',
    icon: 'users'
  },
  {
    id: 'encrypt-archive',
    number: '03',
    phase: 'Protection',
    title: 'Chiffrez, partagez, archivez',
    description:
      'Scellez vos textes et pièces jointes (.vlk), déchiffrez-les en un clic et conservez vos copies chiffrées dans le coffre.',
    outcome: 'Conteneurs scellés .vlk et coffre local',
    icon: 'lock'
  }
];

export const FAQ_ENTRIES: readonly FaqEntry[] = [
  {
    id: 'faq-public-key',
    number: '01',
    question: 'Comment fonctionne votre clé publique pour protéger mes échanges ?',
    answer:
      'Votre clé publique permet à vos contacts de chiffrer un message ou un document à votre intention. Seule votre clé privée locale permet de le déchiffrer.',
    icon: 'lock'
  },
  {
    id: 'faq-private-keys',
    number: '02',
    question: 'Qui a accès à mes clés privées et où sont-elles stockées ?',
    answer:
      'Vos clés privées restent chiffrées localement dans votre navigateur à partir de votre phrase secrète. Elles ne sont jamais envoyées au serveur.',
    icon: 'shield'
  },
  {
    id: 'faq-sovereignty',
    number: '03',
    question: 'En quoi FASOLOCK garantit-il notre souveraineté numérique ?',
    answer:
      'Chaque opération de chiffrement, de signature numérique et de vérification s’exécute sur votre appareil sans dépendre d’un tiers pour conserver vos secrets.',
    icon: 'file'
  },
  {
    id: 'faq-revocation',
    number: '04',
    question: 'Comment révoquer une identité en cas de perte ou de compromission ?',
    answer:
      'Utilisez votre code de récupération hors ligne pour révoquer immédiatement votre clé dans l’annuaire.',
    icon: 'key',
    actionLabel: 'Ouvrir la révocation d’identité'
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
  },
  {
    id: 'linkedin',
    label: 'LinkedIn',
    value: 'www.linkedin.com/in/yameogo-idrissa',
    href: 'https://www.linkedin.com/in/yameogo-idrissa',
    icon: 'linkedin'
  }
];

export const CONTACT_INFO = {
  address: 'Ouagadougou, Burkina Faso',
  phoneDisplay: '+226 05 81 89 59',
  phoneHref: 'tel:0022605818959',
  email: CONTACT_SUPPORT_EMAIL,
  emailHref: `mailto:${CONTACT_SUPPORT_EMAIL}`,
  linkedinLabel: 'linkedin.com/in/yameogo-idrissa',
  linkedinHref: 'https://www.linkedin.com/in/yameogo-idrissa'
} as const;

export const FOOTER_RESOURCE_LINKS: readonly FooterLink[] = [
  { label: 'Principes de sécurité', href: '#fonctionnalites' },
  { label: 'Guide utilisateur', href: '#comment-ca-marche' }
];
