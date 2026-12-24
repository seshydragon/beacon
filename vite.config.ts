import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import {
  CONTENT_SECURITY_POLICY,
  DEV_CONTENT_SECURITY_POLICY,
  META_CONTENT_SECURITY_POLICY,
} from './server/csp.mjs';

function securityHeadersPlugin(): Plugin {
  return {
    name: 'beacon-security-headers',
    configureServer(server) {
      server.middlewares.use((_req, res, next) => {
        res.setHeader('Content-Security-Policy', DEV_CONTENT_SECURITY_POLICY);
        res.setHeader('X-Content-Type-Options', 'nosniff');
        res.setHeader('Referrer-Policy', 'no-referrer');
        res.setHeader('Cross-Origin-Opener-Policy', 'same-origin');
        next();
      });
    },
    configurePreviewServer(server) {
      server.middlewares.use((_req, res, next) => {
        res.setHeader('Content-Security-Policy', CONTENT_SECURITY_POLICY);
        res.setHeader('X-Content-Type-Options', 'nosniff');
        res.setHeader('Referrer-Policy', 'no-referrer');
        res.setHeader('Cross-Origin-Opener-Policy', 'same-origin');
        res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
        next();
      });
    },
    transformIndexHtml(html, ctx) {
      // Dev keeps Vite's inline React refresh preamble; the built index.html
      // and every production response get the strict policy.
      if (ctx.server) return html;
      return html.replace(
        '<head>',
        `<head>\n    <meta http-equiv="Content-Security-Policy" content="${META_CONTENT_SECURITY_POLICY}" />`,
      );
    },
  };
}

const apiProxy = {
  '/api': {
    target: 'http://127.0.0.1:8787',
    changeOrigin: true,
    // The connector validates Host and Origin. A development proxy is allowed
    // to present itself as the loopback connector; direct production requests
    // must pass the real checks in server/server.mjs.
    headers: { Origin: 'http://127.0.0.1:8787' },
  },
};

export default defineConfig({
  plugins: [react(), securityHeadersPlugin()],
  server: {
    host: '0.0.0.0',
    port: 3000,
    strictPort: true,
    allowedHosts: ['pv-bb0ce7238f6e-710f431d-3346-4b38-8bd0-901814038aba.style.dev'],
    proxy: apiProxy,
  },
  preview: {
    host: '0.0.0.0',
    port: 3000,
    allowedHosts: ['pv-bb0ce7238f6e-710f431d-3346-4b38-8bd0-901814038aba.style.dev'],
    proxy: apiProxy,
  },
  build: {
    target: 'es2022',
  },
});
