import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import type { IncomingMessage, ServerResponse } from 'http';
import path from 'path';
import { defineConfig, type Plugin } from 'vite';

function sanhRoutePlugin(): Plugin {
  const handleSanhRoutes = (
    req: IncomingMessage,
    res: ServerResponse,
    next: () => void,
  ) => {
    const rawUrl = req.url || '';
    const qIndex = rawUrl.indexOf('?');
    const pathname = qIndex >= 0 ? rawUrl.slice(0, qIndex) : rawUrl;
    const search = qIndex >= 0 ? rawUrl.slice(qIndex) : '';

    if (pathname === '/preview-san-tuong-tac.html') {
      res.statusCode = 302;
      res.setHeader('Location', `/sanh${search}`);
      res.end();
      return;
    }

    if (pathname === '/sanh' || pathname === '/sanh/') {
      req.url = `/sanh.html${search}`;
    }

    next();
  };

  return {
    name: 'tltl-sanh-route',
    configureServer(server) {
      server.middlewares.use(handleSanhRoutes);
    },
    configurePreviewServer(server) {
      server.middlewares.use(handleSanhRoutes);
    },
  };
}

export default defineConfig(() => {
  return {
    plugins: [sanhRoutePlugin(), react(), tailwindcss()],
    // Keep local VITE_* credentials tied to this frontend even when Vite is launched elsewhere.
    envDir: import.meta.dirname,
    build: {
      rolldownOptions: {
        input: {
          app: path.resolve(import.meta.dirname, 'index.html'),
          sanh: path.resolve(import.meta.dirname, 'sanh.html'),
          sanhLegacy: path.resolve(import.meta.dirname, 'preview-san-tuong-tac.html'),
        },
      },
    },
    resolve: {
      alias: {
        '@': path.resolve(import.meta.dirname, '.'),
      },
    },
    server: {
      headers: {
        // Google Identity Services uses postMessage across its popup window.
        'Cross-Origin-Opener-Policy': 'same-origin-allow-popups',
      },
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
