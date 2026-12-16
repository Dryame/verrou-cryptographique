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
  publicAsset('assets/aistudio/chiffrement_14549487.png'),
  publicAsset('images/chiffrement.png'),
  publicAsset('images/accueil.png')
] as const;

export const DECHIFFREMENT_IMAGE_CANDIDATES = [
  publicAsset('assets/aistudio/dechiffrement_a194ac21.png'),
  publicAsset('images/dechiffrement.png'),
  publicAsset('images/accueil.png')
] as const;

export const WORKSPACE_NAV_SECTIONS: readonly WorkspaceNavSection[] = [
  {
    id: 'main',
    title: 'Atelier',
    tabs: ['chiffrer', 'dechiffrer', 'contacts', 'coffre']
  },
  {
    id: 'utility',
    title: 'Gestion',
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
    navLabel: 'Chiffrer',
    sidebarLabel: 'Chiffrer',
    sidebarSublabel: 'Envoyer & protéger',
    imageCandidates: CHIFFREMENT_IMAGE_CANDIDATES,
    cardTitle: 'Chiffrer un échange',
    cardSubtitle: 'Messages et documents protégés localement.',
    whyTitle: 'Protection locale',
    whyLead: 'Seul votre destinataire peut lire l’envoi.',
    whyPoints: [
      'Confidentialité garantie',
      'Intégrité assurée',
      'Transmission sécurisée'
    ]
  },
  dechiffrer: {
    id: 'dechiffrer',
    group: 'main',
    navLabel: 'Déchiffrer',
    sidebarLabel: 'Déchiffrer',
    sidebarSublabel: 'Ouvrir & vérifier',
    imageCandidates: DECHIFFREMENT_IMAGE_CANDIDATES,
    cardTitle: 'Ouvrir un échange',
    cardSubtitle: 'Lecture et vérification directe sur votre appareil.',
    whyTitle: 'Accès sécurisé',
    whyLead: 'Authenticité vérifiée avant ouverture.',
    whyPoints: [
      'Ouverture instantanée',
      'Authenticité contrôlée',
      'Archivage au choix'
    ]
  },
  contacts: {
    id: 'contacts',
    group: 'main',
    navLabel: 'Contacts',
    sidebarLabel: 'Contacts',
    sidebarSublabel: 'Inviter & code SAS',
    imageCandidates: [publicAsset('images/contacts.png'), publicAsset('images/accueil.png')],
    cardTitle: 'Contacts & SAS',
    cardSubtitle: 'Invitez et vérifiez vos correspondants.',
    whyTitle: 'Annuaire local',
    whyLead: 'Vos contacts vérifiés en un endroit.',
    whyPoints: [
      'Partage QR ou lien',
      'Vérification SAS',
      'Archives associées'
    ]
  },
  coffre: {
    id: 'coffre',
    group: 'main',
    navLabel: 'Coffre',
    sidebarLabel: 'Coffre',
    sidebarSublabel: 'Archives locales',
    imageCandidates: [publicAsset('images/coffre.png'), publicAsset('images/accueil.png')],
    cardTitle: 'Coffre local',
    cardSubtitle: 'Vos archives et documents personnels chiffrés.',
    whyTitle: 'Stockage local',
    whyLead: 'Vos éléments chiffrés restent sur cet appareil.',
    whyPoints: [
      'Filtres par type',
      'Documents personnels',
      'Accès rapide'
    ]
  },
  parametres: {
    id: 'parametres',
    group: 'utility',
    navLabel: 'Paramètres',
    sidebarLabel: 'Paramètres',
    sidebarSublabel: 'Identité & sécurité',
    imageCandidates: [publicAsset('images/profil.png'), publicAsset('images/accueil.png')],
    cardTitle: 'Paramètres',
    cardSubtitle: 'Identité, sécurité et préférences.',
    whyTitle: 'Contrôle total',
    whyLead: 'Réglages essentiels sans surcharge.',
    whyPoints: [
      'Identité & QR Code',
      'Passkey & 24 mots',
      'Application & coffre'
    ]
  },
  aide: {
    id: 'aide',
    group: 'utility',
    navLabel: 'Aide & Support',
    sidebarLabel: 'Aide & Support',
    sidebarSublabel: 'Guide & contact',
    imageCandidates: [publicAsset('images/accueil.png')],
    cardTitle: 'Aide & Support',
    cardSubtitle: 'Démarrage rapide et assistance directe.',
    whyTitle: 'Accompagnement',
    whyLead: 'Étapes clés et support direct.',
    whyPoints: [
      'Prise en main rapide',
      'Confidentialité locale',
      'Support direct'
    ]
  }
};
