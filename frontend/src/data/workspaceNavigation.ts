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
    title: 'Échanges',
    tabs: ['chiffrer', 'dechiffrer', 'contacts', 'coffre']
  },
  {
    id: 'utility',
    title: 'Compte',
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
    navLabel: 'Écrire',
    sidebarLabel: 'Écrire',
    sidebarSublabel: 'Nouveau message',
    imageCandidates: CHIFFREMENT_IMAGE_CANDIDATES,
    cardTitle: 'Nouveau message',
    cardSubtitle: 'Écrivez ou partagez un fichier en privé.',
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
    navLabel: 'Reçus',
    sidebarLabel: 'Reçus',
    sidebarSublabel: 'Lire un message',
    imageCandidates: DECHIFFREMENT_IMAGE_CANDIDATES,
    cardTitle: 'Messages reçus',
    cardSubtitle: 'Ouvrez un message ou un fichier reçu.',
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
    sidebarSublabel: 'Vos proches',
    imageCandidates: [publicAsset('images/contacts.png'), publicAsset('images/accueil.png')],
    cardTitle: 'Contacts',
    cardSubtitle: 'Vos proches et vos échanges récents.',
    whyTitle: 'Annuaire local',
    whyLead: 'Vos contacts réunis en un endroit.',
    whyPoints: [
      'Partage QR ou lien',
      'Envoi en un geste',
      'Historique associé'
    ]
  },
  coffre: {
    id: 'coffre',
    group: 'main',
    navLabel: 'Coffre',
    sidebarLabel: 'Coffre',
    sidebarSublabel: 'Messages gardés',
    imageCandidates: [publicAsset('images/coffre.png'), publicAsset('images/accueil.png')],
    cardTitle: 'Coffre',
    cardSubtitle: 'Vos messages et fichiers enregistrés.',
    whyTitle: 'Stockage local',
    whyLead: 'Vos éléments protégés restent sur cet appareil.',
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
    sidebarSublabel: 'Profil & sécurité',
    imageCandidates: [publicAsset('images/profil.png'), publicAsset('images/accueil.png')],
    cardTitle: 'Paramètres',
    cardSubtitle: 'Profil, fond de discussion et sécurité.',
    whyTitle: 'Contrôle total',
    whyLead: 'Réglages essentiels sans surcharge.',
    whyPoints: [
      'Identité & carte',
      'Passkey & urgence',
      'Application & coffre'
    ]
  },
  aide: {
    id: 'aide',
    group: 'utility',
    navLabel: 'Aide',
    sidebarLabel: 'Aide',
    sidebarSublabel: 'Guide & contact',
    imageCandidates: [publicAsset('images/accueil.png')],
    cardTitle: 'Aide',
    cardSubtitle: 'Réponses simples pour bien démarrer.',
    whyTitle: 'Accompagnement',
    whyLead: 'Étapes clés et support direct.',
    whyPoints: [
      'Prise en main rapide',
      'Confidentialité locale',
      'Support direct'
    ]
  }
};
