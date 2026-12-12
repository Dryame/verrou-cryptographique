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
    navLabel: 'Chiffrement',
    sidebarLabel: 'Chiffrer',
    sidebarSublabel: 'Messages & fichiers',
    imageCandidates: CHIFFREMENT_IMAGE_CANDIDATES,
    cardTitle: 'Chiffrer un échange',
    cardSubtitle: 'Protégez vos messages et fichiers avant transmission.',
    whyTitle: 'Pourquoi protéger vos envois ?',
    whyLead: 'Vos messages et documents restent lisibles uniquement par votre destinataire.',
    whyPoints: [
      'Confidentialité garantie',
      'Intégrité assurée',
      'Transmission sécurisée'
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
    cardSubtitle: 'Vérifiez et ouvrez vos messages et documents protégés.',
    whyTitle: 'Accès sécurisé',
    whyLead: 'Vos données restent protégées et vérifiées à chaque étape.',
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
    sidebarSublabel: 'Répertoire & vérification',
    imageCandidates: [publicAsset('images/contacts.png'), publicAsset('images/accueil.png')],
    cardTitle: 'Contacts',
    cardSubtitle: 'Gérez vos correspondants et vérifiez leur code personnel.',
    whyTitle: 'Annuaire local',
    whyLead: 'Gérez vos correspondants en un seul endroit.',
    whyPoints: [
      'Affichage direct',
      'Ajout par carte ou QR Code',
      'Vérification directe'
    ]
  },
  coffre: {
    id: 'coffre',
    group: 'main',
    navLabel: 'Coffre sécurisé',
    sidebarLabel: 'Coffre',
    sidebarSublabel: 'Archives locales',
    imageCandidates: [publicAsset('images/coffre.png'), publicAsset('images/accueil.png')],
    cardTitle: 'Coffre d’archives',
    cardSubtitle: 'Retrouvez vos documents, images et messages classés par catégorie.',
    whyTitle: 'Pourquoi le coffre ?',
    whyLead: 'Vos éléments protégés restent enregistrés directement sur votre appareil.',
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
    cardSubtitle: 'Profil, installation, sauvegarde 24 mots, révocation et préférences.',
    whyTitle: 'Contrôle total',
    whyLead: 'Vos réglages essentiels centralisés sans surcharge.',
    whyPoints: [
      'Installation & verrouillage',
      'Sauvegarde & révocation',
      'Préférences du coffre'
    ]
  },
  aide: {
    id: 'aide',
    group: 'utility',
    navLabel: 'Aide & Support',
    sidebarLabel: 'Aide & Support',
    imageCandidates: [publicAsset('images/accueil.png')],
    cardTitle: 'Aide & Support',
    cardSubtitle: 'L’essentiel pour démarrer et contacter l’équipe FASOLOCK.',
    whyTitle: 'Accompagnement sûr',
    whyLead: 'Étapes clés et assistance directe.',
    whyPoints: [
      'Prise en main immédiate',
      'Confidentialité locale',
      'Support humain réactif'
    ]
  }
};
