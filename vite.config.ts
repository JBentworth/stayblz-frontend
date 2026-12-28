import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { stampServiceWorkerVersion } from './src/swVersion';

const pdfWorkerSrc = new URL('./node_modules/pdfjs-dist/build/pdf.worker.min.mjs', import.meta.url);
const pdfWorkerPublic = new URL('./public/pdf.worker.min.mjs', import.meta.url);

function copyPdfWorker(): Plugin {
  const copy = (dest: URL) => {
    mkdirSync(new URL('.', dest), { recursive: true });
    copyFileSync(pdfWorkerSrc, dest);
  };
  return {
    name: 'copy-pdf-worker',
    buildStart() {
      copy(pdfWorkerPublic);
    },
    configureServer(server) {
      copy(pdfWorkerPublic);
      server.middlewares.use((req, res, next) => {
        if (req.url?.split('?')[0] !== '/pdf.worker.min.mjs') {
          next();
          return;
        }
        res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
        res.end(readFileSync(pdfWorkerSrc));
      });
    },
    closeBundle() {
      copy(new URL('./dist/pdf.worker.min.mjs', import.meta.url));
    },
  };
}

// The version shown next to the logo comes from package.json; the build id from Vercel's commit, or GitHub's when Actions builds it.
const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8'));
const build = (process.env.VERCEL_GIT_COMMIT_SHA || process.env.GITHUB_SHA || 'local').slice(0, 7);
// Preview deployments have no auction rows until the backend is live. Production must not invent sales.
const auctionExamples = process.env.VITE_AUCTION_EXAMPLES === '1' || process.env.VERCEL_ENV === 'preview';

export default defineConfig({
  plugins: [
    react(),
    copyPdfWorker(),
    {
      name: 'stamp-service-worker',
      apply: 'build',
      closeBundle() {
        const file = new URL('./dist/sw.js', import.meta.url);
        writeFileSync(file, stampServiceWorkerVersion(readFileSync(file, 'utf8'), build));
      },
    },
  ],
  define: {
    __APP_VERSION__: JSON.stringify(pkg.version),
    __APP_BUILD__: JSON.stringify(build),
    __AUCTION_EXAMPLES__: JSON.stringify(auctionExamples),
  },
  // Keep the browser support of the existing Vite 5 build.
  build: {
    target: ['chrome87', 'edge88', 'firefox78', 'safari14'],
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (!id.includes('node_modules')) return;
          if (id.includes('pdfjs-dist') || id.includes('pdf-lib') || id.includes('hls.js')) return;
          if (id.includes('@stripe') || id.includes('/stripe-js/')) return 'stripe';
          if (id.includes('react-router')) return 'router';
          if (id.includes('react-dom') || id.includes('/react/')) return 'react';
        },
      },
    },
  },
  server: {
    port: 5173,
    proxy: {
      '/api': {
        target: 'http://localhost:4000',
        changeOrigin: true
      }
    }
  }
});
