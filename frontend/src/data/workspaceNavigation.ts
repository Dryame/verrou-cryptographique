import { publicAsset } from './landingContent';

export type WorkspaceCoreTabId = 'chiffrer' | 'dechiffrer' | 'contacts' | 'coffre';
export type WorkspaceTabId = WorkspaceCoreTabId | 'parametres' | 'aide';
export type WorkspaceNavGroupId = 'main' | 'utility';

export interface WorkspaceTabConfig {
  id: WorkspaceTabId;
  group: WorkspaceNavGroupId;
  navLabel: string;
  sidebarLabel: string;
  sidebarSublabel?: string;
  imageCandidates: readonly string[];
  cardTitle: string;
  cardSubtitle: string;
  whyTitle: string;
  whyLead: string;
  whyPoints: readonly string[];
}

export interface WorkspaceNavSection {
  id: WorkspaceNavGroupId;
  title: string;
  tabs: readonly WorkspaceTabId[];
}

export const CHIFFREMENT_IMAGE_CANDIDATES = [
  '/assets/aistudio/chiffrement_14549487.png',
  publicAsset('images/chiffrement.png'),
  publicAsset('images/accueil.png')
] as const;

export const DECHIFFREMENT_IMAGE_CANDIDATES = [
  '/assets/aistudio/dechiffrement_a194ac21.png',
  publicAsset('images/dechiffrement.png'),
  publicAsset('images/accueil.png')
] as const;

export const WORKSPACE_NAV_SECTIONS: readonly WorkspaceNavSection[] = [
  {
    id: 'main',
    title: 'Espace cryptographique',
    tabs: ['chiffrer', 'dechiffrer', 'contacts', 'coffre']
  },
  {
    id: 'utility',
    title: 'Système & aide',
    tabs: ['parametres', 'aide']
  }
];

export const WORKSPACE_CORE_TABS: readonly WorkspaceTabId[] = [
  'chiffrer',
  'dechiffrer',
  'contacts',
  'coffre',
  'parametres',
  'aide'
];

export const WORKSPACE_TAB_CONFIG: Record<WorkspaceTabId, WorkspaceTabConfig> = {
  chiffrer: {
    id: 'chiffrer',
    group: 'main',
    navLabel: 'Chiffrement',
    sidebarLabel: 'Chiffrer',
    sidebarSublabel: 'Messages & fichiers .vlk',
    imageCandidates: CHIFFREMENT_IMAGE_CANDIDATES,
    cardTitle: 'Chiffrer un message',
    cardSubtitle: 'Saisissez votre message et choisissez un destinataire pour le chiffrer.',
    whyTitle: 'Pourquoi chiffrer ?',
    whyLead: 'Le chiffrement protège vos messages et fichiers contre tout accès non autorisé.',
    whyPoints: [
      'Confidentialité garantie',
      'Échange sécurisé',
      'Souveraineté numérique'
    ]
  },
  dechiffrer: {
    id: 'dechiffrer',
    group: 'main',
    navLabel: 'Déchiffrement',
    sidebarLabel: 'Déchiffrer',
    sidebarSublabel: 'Lecture & vérification',
    imageCandidates: DECHIFFREMENT_IMAGE_CANDIDATES,
    cardTitle: 'Déchiffrer un message',
    cardSubtitle: 'Importez un fichier .vlk ou collez le message chiffré pour le déchiffrer.',
    whyTitle: 'Pourquoi vérifier ?',
    whyLead: 'Chaque contenu est authentifié localement par signature Ed25519 avant toute lecture.',
    whyPoints: [
      'Ouverture instantanée',
      'Authenticité contrôlée',
      'Aucune trace serveur'
    ]
  },
  contacts: {
    id: 'contacts',
    group: 'main',
    navLabel: 'Contacts',
    sidebarLabel: 'Contacts',
    sidebarSublabel: 'Annuaire & codes SAS',
    imageCandidates: [publicAsset('images/contacts.png'), publicAsset('images/accueil.png')],
    cardTitle: 'Carnet de contacts',
    cardSubtitle: 'Partagez votre clé publique et validez l’empreinte de vos correspondants.',
    whyTitle: 'Pourquoi valider ?',
    whyLead: 'Le code SAS garantit que la clé publique appartient réellement à votre interlocuteur.',
    whyPoints: [
      'Identités vérifiées SAS',
      'Contrôle de révocation',
      'Échanges sans intermédiaire'
    ]
  },
  coffre: {
    id: 'coffre',
    group: 'main',
    navLabel: 'Coffre sécurisé',
    sidebarLabel: 'Coffre',
    sidebarSublabel: 'Archives locales scellées',
    imageCandidates: [publicAsset('images/coffre.png'), publicAsset('images/accueil.png')],
    cardTitle: 'Coffre d’archives',
    cardSubtitle: 'Conservez et rouvrez vos cryptogrammes scellés localement dans votre navigateur.',
    whyTitle: 'Pourquoi le coffre ?',
    whyLead: 'Seuls vos cryptogrammes authentifiés restent stockés localement sous votre contrôle.',
    whyPoints: [
      'Aucune donnée en clair',
      'Réouverture en un clic',
      'Lié à votre empreinte'
    ]
  },
  parametres: {
    id: 'parametres',
    group: 'utility',
    navLabel: 'Paramètres',
    sidebarLabel: 'Paramètres',
    imageCandidates: [publicAsset('images/profil.png'), publicAsset('images/accueil.png')],
    cardTitle: 'Paramètres de sécurité',
    cardSubtitle: 'Consultez votre identité locale et préparez vos préférences de sécurité.',
    whyTitle: 'Souveraineté locale',
    whyLead: 'Vos clés privées Argon2id et Ed25519 restent exclusivement dérivées sur votre appareil.',
    whyPoints: [
      'Clés locales chiffrées',
      'Révocation hors ligne',
      'Configuration modulable'
    ]
  },
  aide: {
    id: 'aide',
    group: 'utility',
    navLabel: 'Aide & Support',
    sidebarLabel: 'Aide & Support',
    imageCandidates: [publicAsset('images/accueil.png')],
    cardTitle: 'Aide & Support',
    cardSubtitle: 'Bonnes pratiques et repères essentiels pour vos échanges chiffrés FASOLOCK.',
    whyTitle: 'Accompagnement sûr',
    whyLead: 'Retrouvez les étapes clés pour protéger, partager et révoquer vos accès en autonomie.',
    whyPoints: [
      'Échanges guidés en 3 étapes',
      'Vérification SAS simplifiée',
      'Support prêt à configurer'
    ]
  }
};
