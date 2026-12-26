import fs from 'node:fs';
import path from 'node:path';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { fileURLToPath } from 'node:url';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

interface SiblingMount {
  slug: string;
  folder: string;
  distDir: string;
}

const SIBLING_MOUNTS: SiblingMount[] = [
  {
    slug: 'thumbforge',
    folder: 'ThumbForge',
    distDir: path.resolve(__dirname, '../ThumbForge/dist'),
  },
  {
    slug: 'funkpocket',
    folder: 'FunkPocket',
    distDir: path.resolve(__dirname, '../FunkPocket/dist'),
  },
  {
    slug: 'flatpickforge',
    folder: 'FlatpickForge',
    distDir: path.resolve(__dirname, '../FlatpickForge/dist'),
  },
  {
    slug: 'pentatonictarget',
    folder: 'PentatonicTarget',
    distDir: path.resolve(__dirname, '../PentatonicTarget/dist'),
  },
];

const MIME_TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.json': 'application/json; charset=utf-8',
  '.woff2': 'font/woff2',
  '.wasm': 'application/wasm',
};

function createSiblingMiddleware() {
  return (req: IncomingMessage, res: ServerResponse, next: () => void) => {
    const rawUrl = req.url ?? '/';
    const [pathname] = rawUrl.split('?');

    for (const mount of SIBLING_MOUNTS) {
      const exactPrefix = `/apps/${mount.slug}`;
      const slashPrefix = `${exactPrefix}/`;

      if (pathname === exactPrefix) {
        const query = rawUrl.includes('?') ? rawUrl.slice(rawUrl.indexOf('?')) : '';
        res.statusCode = 302;
        res.setHeader('Location', `${slashPrefix}${query}`);
        res.end();
        return;
      }

      if (!pathname.startsWith(slashPrefix)) {
        continue;
      }

      const indexPath = path.join(mount.distDir, 'index.html');
      if (!fs.existsSync(indexPath)) {
        res.statusCode = 503;
        res.setHeader('Content-Type', 'text/html; charset=utf-8');
        res.end(`<!doctype html>
<html lang="en">
  <head><meta charset="UTF-8"><title>${mount.folder} not built</title></head>
  <body style="background:#0c0a09;color:#f5efe6;font-family:system-ui,sans-serif;display:flex;align-items:center;justify-content:center;min-height:100vh;margin:0;padding:2rem;">
    <div style="max-width:480px;border:1px solid #292524;background:#1c1917;border-radius:16px;padding:1.5rem;">
      <h1 style="margin:0 0 0.5rem;font-size:1.25rem;color:#fbbf24;">${mount.folder} build not found</h1>
      <p style="margin:0 0 1rem;color:#d6d3d1;line-height:1.5;">To mount <strong>${mount.folder}</strong> inside the hub on localhost, build it first:</p>
      <pre style="margin:0;background:#0c0a09;border:1px solid #292524;border-radius:8px;padding:0.75rem 1rem;color:#34d399;overflow:auto;">cd ../${mount.folder} &amp;&amp; npm run build</pre>
    </div>
  </body>
</html>`);
        return;
      }

      const relativeSubpath = decodeURIComponent(pathname.slice(slashPrefix.length));
      const requestedPath =
        relativeSubpath === '' || relativeSubpath.endsWith('/')
          ? path.join(mount.distDir, relativeSubpath, 'index.html')
          : path.join(mount.distDir, relativeSubpath);

      const resolved = path.resolve(requestedPath);
      const isInside =
        resolved === mount.distDir || resolved.startsWith(`${mount.distDir}${path.sep}`);

      if (!isInside) {
        res.statusCode = 403;
        res.end('Forbidden');
        return;
      }

      const targetPath =
        fs.existsSync(resolved) && fs.statSync(resolved).isFile() ? resolved : indexPath;

      const ext = path.extname(targetPath).toLowerCase();
      res.statusCode = 200;
      res.setHeader('Content-Type', MIME_TYPES[ext] ?? 'application/octet-stream');
      fs.createReadStream(targetPath).pipe(res);
      return;
    }

    next();
  };
}

function mountSiblingAppsPlugin(): Plugin {
  return {
    name: 'mount-sibling-practice-apps',
    configureServer(server) {
      server.middlewares.use(createSiblingMiddleware());
    },
    configurePreviewServer(server) {
      server.middlewares.use(createSiblingMiddleware());
    },
  };
}

export default defineConfig({
  base: './',
  plugins: [react(), tailwindcss(), mountSiblingAppsPlugin()],
  server: {
    port: 5179,
  },
  preview: {
    port: 5179,
  },
});
