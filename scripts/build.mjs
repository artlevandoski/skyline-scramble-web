// Packages the game for hosting:  npm run build  ->  dist/
// There is nothing to compile. This copies only the files players need, turns channel1940.html into
// index.html, and adds the web extras from web/ (icons, share image, manifest, leaderboard overlay).
// Everything uses relative paths, so dist/ works from any folder, e.g. skylinescramble.totgu.com/play/.
import { cp, mkdir, readFile, readdir, rm, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const dist = path.join(root, 'dist');
const from = (p) => path.join(root, p), to = (p) => path.join(dist, p);

await rm(dist, { recursive: true, force: true });
await mkdir(dist, { recursive: true });

// the page, with the web-only tags added
const head = `  <meta name="description" content="Skyline Scramble: fly a Spitfire and hold the line over the Channel for as long as you can." />
  <link rel="icon" type="image/png" sizes="32x32" href="./favicon-32.png" />
  <link rel="apple-touch-icon" href="./apple-touch-icon.png" />
  <link rel="manifest" href="./manifest.webmanifest" />
  <meta property="og:type" content="website" />
  <meta property="og:title" content="Skyline Scramble" />
  <meta property="og:description" content="Fly a Spitfire and hold the line over the Channel for as long as you can." />
  <meta property="og:image" content="https://skylinescramble.totgu.com/og-image.jpg" />
  <meta name="twitter:card" content="summary_large_image" />
</head>`;
const body = `  <!-- Online leaderboard for skylinescramble.totgu.com (source: web/leaderboard.js) -->
  <script src="./leaderboard.js" defer></script>
</body>`;
const page = await readFile(from('channel1940.html'), 'utf8');
if (!page.includes('</head>') || !page.includes('</body>')) throw new Error('channel1940.html: missing </head> or </body>');
await writeFile(to('index.html'), page.replace('</head>', head).replace('</body>', body));

// the game: everything except dev tools and the full-size logo (the game uses the WebP one)
const skip = new Set([from('src/dev'), from('assets/images/skyline-scramble-logo.png')]);
const filter = (src) => !skip.has(path.normalize(src));
for (const p of ['styles.css', 'icon.svg', 'src', 'assets']) await cp(from(p), to(p), { recursive: true, filter });
await cp(from('web'), dist, { recursive: true });

let files = 0, bytes = 0;
for (const e of await readdir(dist, { recursive: true, withFileTypes: true })) {
  if (!e.isFile()) continue;
  files++;
  bytes += (await stat(path.join(e.parentPath, e.name))).size;
}
console.log(`dist/ ready: ${files} files, ${(bytes / 1024 / 1024).toFixed(1)} MB`);
