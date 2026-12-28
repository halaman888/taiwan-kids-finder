import fs from 'node:fs';
import path from 'node:path';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { buildMergedCatalog, buildMergedEventsCatalog } from './scripts/merge-catalog.mjs';
import { buildMoodContext } from './functions/moodContext.js';

function loadCatalogs() {
  const spots = buildMergedCatalog({ writeToDisk: false, quiet: true });
  const events = buildMergedEventsCatalog({ writeToDisk: false, quiet: true });
  return {
    spotsJson: JSON.stringify(spots.payload),
    spotsVersion: spots.version,
    eventsJson: JSON.stringify(events.payload),
    eventsVersion: events.version,
  };
}

function staticKidsCatalogPlugin(): Plugin {
  let cached = loadCatalogs();
  const dataDir = path.resolve(process.cwd(), 'data');

  return {
    name: 'static-kids-catalog',
    configureServer(server) {
      const watchedFiles = [
        path.join(dataDir, 'spots-curated.json'),
        path.join(dataDir, 'spots-gov.json'),
        path.join(dataDir, 'events-curated.json'),
        path.join(dataDir, 'events-gov.json'),
      ];
      for (const file of watchedFiles) {
        if (fs.existsSync(file)) {
          server.watcher.add(file);
        }
      }
      server.watcher.on('change', (changedPath) => {
        if (changedPath.startsWith(dataDir) && changedPath.endsWith('.json')) {
          try {
            cached = loadCatalogs();
          } catch (err) {
            console.error('[static-kids-catalog] Failed to reload catalogs:', err);
          }
        }
      });

      server.middlewares.use(async (req, res, next) => {
        const cleanPath = req.url ? req.url.split('?')[0] : '';
        if (cleanPath === '/data/spots.json') {
          res.setHeader('Content-Type', 'application/json; charset=utf-8');
          res.setHeader('Cache-Control', 'no-cache');
          res.end(cached.spotsJson);
          return;
        }
        if (cleanPath === '/data/events.json') {
          res.setHeader('Content-Type', 'application/json; charset=utf-8');
          res.setHeader('Cache-Control', 'no-cache');
          res.end(cached.eventsJson);
          return;
        }
        if (cleanPath === '/api/mood-context') {
          try {
            const url = new URL(req.url!, 'http://localhost');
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
      cached = loadCatalogs();
      this.emitFile({
        type: 'asset',
        fileName: 'data/spots.json',
        source: cached.spotsJson,
      });
      this.emitFile({
        type: 'asset',
        fileName: 'data/events.json',
        source: cached.eventsJson,
      });
    },
  };
}

const initialCatalogs = loadCatalogs();

export default defineConfig({
  plugins: [react(), tailwindcss(), staticKidsCatalogPlugin()],
  define: {
    __CATALOG_VERSION__: JSON.stringify(initialCatalogs.spotsVersion),
    __EVENTS_VERSION__: JSON.stringify(initialCatalogs.eventsVersion),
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
