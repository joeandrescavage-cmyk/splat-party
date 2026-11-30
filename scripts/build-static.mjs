// Builds an offline preview of the game (Training Island + Practice vs Bots)
// as plain static files that can be hosted anywhere, no game server needed.
// Usage: node scripts/build-static.mjs <outDir>
import { readFileSync, writeFileSync, mkdirSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const OUT = path.resolve(process.argv[2] || path.join(ROOT, 'dist-static'));
const files = [];

function walk(dir, base = dir) {
  for (const f of readdirSync(dir)) {
    const p = path.join(dir, f);
    if (statSync(p).isDirectory()) walk(p, base); else files.push([p, path.relative(base, p)]);
  }
}

function emit(rel, content) {
  const p = path.join(OUT, rel);
  mkdirSync(path.dirname(p), { recursive: true });
  writeFileSync(p, content);
  return rel;
}

const out = [];
// JavaScript: turn absolute "/shared/..." imports into relative ones.
walk(path.join(ROOT, 'public', 'js'));
const jsFiles = files.splice(0);
for (const [abs, rel] of jsFiles) {
  const target = path.join('js', rel);
  const up = path.relative(path.dirname(target), 'shared') || '.';
  const src = readFileSync(abs, 'utf8').replace(/from '\/shared\//g, `from '${up}/`).replace(/import\('\/shared\//g, `import('${up}/`);
  out.push(emit(target, src));
}
walk(path.join(ROOT, 'shared'));
for (const [abs, rel] of files.splice(0)) out.push(emit(path.join('shared', rel), readFileSync(abs)));
walk(path.join(ROOT, 'public', 'img'));
for (const [abs, rel] of files.splice(0)) out.push(emit(path.join('img', rel), readFileSync(abs)));
// CSS: relative image URLs.
out.push(emit('style.css', readFileSync(path.join(ROOT, 'public', 'style.css'), 'utf8').replace(/url\(\/img\//g, 'url(img/')));

// HTML: a page fragment (the host adds the document skeleton), offline flag on.
let html = readFileSync(path.join(ROOT, 'public', 'index.html'), 'utf8');
const head = /<head>([\s\S]*?)<\/head>/.exec(html)[1];
const body = /<body>([\s\S]*?)<\/body>/.exec(html)[1];
const headKeep = head.split('\n').filter(l => /<title>|fonts\.googleapis|style\.css/.test(l)).join('\n')
  .replace('href="/style.css"', 'href="style.css"');
const bodyOut = body
  .replace(/<script src="\/vendor\/babylon\/babylon\.js[^"]*"><\/script>/, '<script src="https://cdn.jsdelivr.net/npm/babylonjs@7.54.3/babylon.js"></script>\n  <script>window.SPLAT_OFFLINE = true;</script>')
  .replace(/<script src="\/vendor\/babylon-loaders\/[^"]*"><\/script>/, '<script src="https://cdn.jsdelivr.net/npm/babylonjs-loaders@7.54.3/babylonjs.loaders.min.js"></script>')
  .replace('src="/js/main.js"', 'src="js/main.js"');
emit('index.html', `${headKeep}\n${bodyOut}`);
writeFileSync(path.join(OUT, 'files.json'), JSON.stringify(out, null, 0));
console.log(`built ${out.length + 1} files into ${OUT}`);
