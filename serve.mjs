// Zero-dependency static dev server.  Usage:  node serve.mjs [port]   (or PORT env var)
import http from 'node:http';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.dirname(fileURLToPath(import.meta.url));
const port = Number(process.env.PORT || process.argv[2]) || 8080;
const types = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
  '.webmanifest': 'application/manifest+json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.ico': 'image/x-icon',
  '.mp3': 'audio/mpeg',
  '.ogg': 'audio/ogg',
  '.wav': 'audio/wav',
};

// Dev-only asset export (used by src/dev/export-assets.js): with --export, POST /__export/<path>
// writes the request body to ./export/<path>. Off by default, and never outside ./export.
const allowExport = process.argv.includes('--export');
const exportRoot = path.join(root, 'export');

http
  .createServer(async (req, res) => {
    if (allowExport && req.method === 'POST' && req.url.startsWith('/__export/')) {
      const rel = decodeURIComponent(req.url.slice('/__export/'.length));
      const file = path.join(exportRoot, path.normalize(rel));
      if (!file.startsWith(exportRoot + path.sep)) {
        res.writeHead(403).end('Forbidden');
        return;
      }
      const chunks = [];
      for await (const c of req) chunks.push(c);
      await mkdir(path.dirname(file), { recursive: true });
      await writeFile(file, Buffer.concat(chunks));
      res.writeHead(200).end('ok');
      return;
    }
    try {
      let p = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
      if (p.endsWith('/')) p += 'index.html';
      const file = path.join(root, path.normalize(p));
      if (!file.startsWith(root)) {
        res.writeHead(403).end('Forbidden');
        return;
      }
      const data = await readFile(file);
      res.writeHead(200, {
        'Content-Type': types[path.extname(file).toLowerCase()] || 'application/octet-stream',
        'Cache-Control': 'no-cache',
      });
      res.end(data);
    } catch {
      res.writeHead(404).end('Not found');
    }
  })
  .listen(port, () => console.log(`Running at http://localhost:${port}${allowExport ? ' (asset export enabled)' : ''}`));
