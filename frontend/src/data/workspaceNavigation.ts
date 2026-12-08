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
    cardTitle: 'Chiffrer un échange',
    cardSubtitle: 'Choisissez un destinataire puis rédigez votre message ou joignez un document.',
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
    sidebarSublabel: 'Lecture & visionneuse',
    imageCandidates: DECHIFFREMENT_IMAGE_CANDIDATES,
    cardTitle: 'Déchiffrer un échange',
    cardSubtitle: 'Importez un fichier .vlk ou collez le message chiffré pour le lire et l’apercevoir.',
    whyTitle: 'Pourquoi vérifier ?',
    whyLead: 'Chaque contenu est authentifié localement par signature numérique avant toute lecture.',
    whyPoints: [
      'Ouverture instantanée',
      'Authenticité contrôlée',
      'Archivage paramétrable'
    ]
  },
  contacts: {
    id: 'contacts',
    group: 'main',
    navLabel: 'Contacts',
    sidebarLabel: 'Contacts',
    sidebarSublabel: 'Annuaire & ajout',
    imageCandidates: [publicAsset('images/contacts.png'), publicAsset('images/accueil.png')],
    cardTitle: 'Contacts',
    cardSubtitle: 'Consultez votre répertoire local et enregistrez de nouveaux correspondants VERROU.',
    whyTitle: 'Annuaire local',
    whyLead: 'Gérez vos correspondants en un seul endroit.',
    whyPoints: [
      'Affichage direct',
      'Ajout par carte VERROU',
      'Vérification en arrière-plan'
    ]
  },
  coffre: {
    id: 'coffre',
    group: 'main',
    navLabel: 'Coffre sécurisé',
    sidebarLabel: 'Coffre',
    sidebarSublabel: 'Classé par type & contact',
    imageCandidates: [publicAsset('images/coffre.png'), publicAsset('images/accueil.png')],
    cardTitle: 'Coffre d’archives',
    cardSubtitle: 'Retrouvez vos documents, images et messages classés par type et par contact associé.',
    whyTitle: 'Pourquoi le coffre ?',
    whyLead: 'Seuls vos cryptogrammes authentifiés restent stockés localement et triés selon vos préférences.',
    whyPoints: [
      'Classement par type & contact',
      'Archivage auto paramétrable',
      'Réouverture en un clic'
    ]
  },
  parametres: {
    id: 'parametres',
    group: 'utility',
    navLabel: 'Paramètres',
    sidebarLabel: 'Paramètres',
    imageCandidates: [publicAsset('images/profil.png'), publicAsset('images/accueil.png')],
    cardTitle: 'Paramètres',
    cardSubtitle: 'Centralisez votre profil, clé publique VERROU, confidentialité et archivage automatique.',
    whyTitle: 'Contrôle total',
    whyLead: 'Vos clés, votre code de récupération et l’archivage automatique sont centralisés ici.',
    whyPoints: [
      'Clé publique & récupération',
      'Archivage auto activable',
      'Verrouillage d’inactivité'
    ]
  },
  aide: {
    id: 'aide',
    group: 'utility',
    navLabel: 'Aide & Support',
    sidebarLabel: 'Aide & Support',
    imageCandidates: [publicAsset('images/accueil.png')],
    cardTitle: 'Aide & Support',
    cardSubtitle: 'Guide d’utilisation claire et coordonnées d’assistance directe FASOLOCK.',
    whyTitle: 'Accompagnement sûr',
    whyLead: 'Retrouvez les étapes clés pour échanger, archiver et révoquer vos accès en autonomie.',
    whyPoints: [
      'Contacts directs sans jargon',
      'Visionneuse intégrée',
      'Support humain réactif'
    ]
  }
};
