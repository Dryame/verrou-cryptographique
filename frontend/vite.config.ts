import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import { defineConfig, loadEnv } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';
import { buildContentSecurityPolicy } from './src/security/csp';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  const rawBasePath = (env.VITE_BASE_PATH || '/').trim() || '/';
  const basePath = rawBasePath.endsWith('/') ? rawBasePath : `${rawBasePath}/`;
  const buildCsp = buildContentSecurityPolicy({
    apiBaseUrl: env.VITE_API_BASE_URL,
    includeFrameAncestors: false
  });

  return {
    base: basePath,
    plugins: [
      react(),
      tailwindcss(),
      {
        name: 'inject-strict-csp-meta',
        apply: 'build',
        transformIndexHtml(html: string): string {
          const metaTag = `    <meta http-equiv="Content-Security-Policy" content="${buildCsp.replace(/"/g, '&quot;')}" />\n`;
          return html.replace('</head>', `${metaTag}  </head>`);
        },
      },
      VitePWA({
        registerType: 'autoUpdate',
        includeAssets: [
          'favicon.svg',
          'apple-touch-icon.png',
          'pwa-192x192.png',
          'pwa-512x512.png',
          'pwa-maskable-512x512.png',
        ],
        manifest: {
          id: basePath,
          name: 'FASOLOCK — Souveraineté numérique',
          short_name: 'FASOLOCK',
          description:
            'Messagerie et registre d’identités chiffrés de bout en bout, avec clés conservées exclusivement sur votre appareil.',
          lang: 'fr',
          dir: 'ltr',
          categories: ['security', 'productivity', 'utilities'],
          theme_color: '#064e2b',
          background_color: '#f5f7f6',
          display: 'standalone',
          start_url: basePath,
          scope: basePath,
          orientation: 'any',
          icons: [
            {
              src: 'pwa-192x192.png',
              sizes: '192x192',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: 'pwa-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: 'pwa-maskable-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'maskable',
            },
          ],
          shortcuts: [
            {
              name: 'Écrire un message',
              short_name: 'Écrire',
              description: 'Chiffrer et envoyer un message ou un fichier',
              url: `${basePath}?tab=chiffrer`,
              icons: [{ src: 'pwa-192x192.png', sizes: '192x192', type: 'image/png' }],
            },
            {
              name: 'Messages reçus',
              short_name: 'Reçus',
              description: 'Consulter et ouvrir les messages reçus',
              url: `${basePath}?tab=dechiffrer`,
              icons: [{ src: 'pwa-192x192.png', sizes: '192x192', type: 'image/png' }],
            },
            {
              name: 'Contacts',
              short_name: 'Contacts',
              description: 'Gérer et vérifier vos correspondants',
              url: `${basePath}?tab=contacts`,
              icons: [{ src: 'pwa-192x192.png', sizes: '192x192', type: 'image/png' }],
            },
            {
              name: 'Coffre personnel',
              short_name: 'Coffre',
              description: 'Accéder à vos archives chiffrées locales',
              url: `${basePath}?tab=coffre`,
              icons: [{ src: 'pwa-192x192.png', sizes: '192x192', type: 'image/png' }],
            },
          ],
          share_target: {
            action: basePath,
            method: 'GET',
            params: {
              title: 'share_title',
              text: 'share_text',
              url: 'share_url',
            },
          },
          file_handlers: [
            {
              action: basePath,
              accept: {
                'application/vnd.fasolock.vlk': ['.vlk'],
                'text/plain': ['.vlk'],
              },
            },
          ],
        },
        workbox: {
          cleanupOutdatedCaches: true,
          navigateFallbackDenylist: [/^\/api\//, /^\/ws\//],
          globPatterns: ['**/*.{js,css,html,ico,png,svg,webp,wasm,woff2,woff}'],
          globIgnores: [
            '**/assets/aistudio/image_*',
            '**/assets/aistudio/Capture_*',
            '**/assets/aistudio/Connexion_*',
            '**/assets/aistudio/Tableau_*',
            '**/assets/aistudio/Interface_*',
            '**/assets/aistudio/FASOLOCK_*',
            '**/assets/aistudio/Logo_*',
            '**/assets/aistudio/compte_*',
            '**/assets/aistudio/connexion_*',
            '**/assets/aistudio/connex_*',
            '**/assets/aistudio/Paste_*',
            '**/assets/aistudio/*.md',
          ],
          maximumFileSizeToCacheInBytes: 3 * 1024 * 1024,
        },
        devOptions: {
          enabled: true,
          type: 'module',
        },
      }),
      // Copies src/assets into dist/ so root-relative URLs like
      // "/src/assets/images/..." (e.g. generate_image output) still resolve
      // in production builds. Do not remove.
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(__dirname, 'dist');
          const srcAssets = path.resolve(__dirname, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, { recursive: true, force: true });
          }
        },
      },
    ],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    worker: {
      format: 'es' as const,
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
