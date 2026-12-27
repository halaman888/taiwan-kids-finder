import fs from 'node:fs';
import path from 'node:path';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { buildMergedCatalog } from './scripts/merge-catalog.mjs';
import { buildMoodContext } from './functions/moodContext.js';

function loadCatalog() {
  const { payload, version } = buildMergedCatalog({
    writeToDisk: false,
    quiet: true,
  });
  return {
    json: JSON.stringify(payload),
    version,
  };
}

function staticKidsCatalogPlugin(): Plugin {
  let cached = loadCatalog();
  const dataDir = path.resolve(process.cwd(), 'data');

  return {
    name: 'static-kids-catalog',
    configureServer(server) {
      // Rebuild in-memory catalog whenever data/*.json changes during dev
      const watchedFiles = [
        path.join(dataDir, 'spots-curated.json'),
        path.join(dataDir, 'spots-gov.json'),
      ];
      for (const file of watchedFiles) {
        if (fs.existsSync(file)) {
          server.watcher.add(file);
        }
      }
      server.watcher.on('change', (changedPath) => {
        if (changedPath.startsWith(dataDir) && changedPath.endsWith('.json')) {
          try {
            cached = loadCatalog();
          } catch (err) {
            console.error('[static-kids-catalog] Failed to reload catalog:', err);
          }
        }
      });

      server.middlewares.use(async (req, res, next) => {
        if (req.url && req.url.split('?')[0] === '/data/spots.json') {
          res.setHeader('Content-Type', 'application/json; charset=utf-8');
          res.setHeader('Cache-Control', 'no-cache');
          res.end(cached.json);
          return;
        }
        if (req.url && req.url.split('?')[0] === '/api/mood-context') {
          try {
            const url = new URL(req.url, 'http://localhost');
            const city = url.searchParams.get('city') || '臺北市';
            const payload = await buildMoodContext(city);
            res.setHeader('Content-Type', 'application/json; charset=utf-8');
            res.setHeader('Cache-Control', 'no-cache');
            res.end(JSON.stringify(payload));
          } catch (err) {
            res.statusCode = 500;
            res.end(JSON.stringify({ ok: false, error: String(err) }));
          }
          return;
        }
        next();
      });
    },
    generateBundle() {
      cached = loadCatalog();
      this.emitFile({
        type: 'asset',
        fileName: 'data/spots.json',
        source: cached.json,
      });
    },
  };
}

const initialCatalog = loadCatalog();

export default defineConfig({
  plugins: [react(), tailwindcss(), staticKidsCatalogPlugin()],
  define: {
    __CATALOG_VERSION__: JSON.stringify(initialCatalog.version),
  },
  server: {
    port: 5173,
    host: true,
  },
  build: {
    outDir: 'dist',
    sourcemap: false,
    rollupOptions: {
      output: {
        manualChunks: {
          leaflet: ['leaflet', 'leaflet.markercluster'],
          icons: ['lucide-react'],
        },
      },
    },
  },
});
