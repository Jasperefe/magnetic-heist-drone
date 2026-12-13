// Build script.
//   node tools/build.mjs           → dist/bundle.js for Pillowfort / GitHub Pages
//                                    (Three.js & Rapier come from the import map in index.html)
//   node tools/build.mjs gd        → build/gd/ : self-contained GameDistribution package
//                                    (Three.js & Rapier bundled in, GD SDK in index.html, no Pillowfort scripts)
import { build } from 'esbuild';
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const target = process.argv[2] === 'gd' ? 'gd' : 'pillowfort';

const common = {
  entryPoints: [path.join(root, 'src/main.ts')],
  bundle: true,
  format: 'esm',
  target: 'es2020',
  logLevel: 'warning',
};

if (target === 'pillowfort') {
  await build({
    ...common,
    outfile: path.join(root, 'dist/bundle.js'),
    external: ['three', 'three/*', '@dimforge/rapier3d-compat'],
  });
  console.log('built dist/bundle.js (Pillowfort)');
} else {
  const out = path.join(root, 'build/gd');
  fs.rmSync(out, { recursive: true, force: true });
  fs.mkdirSync(path.join(out, 'dist'), { recursive: true });
  await build({
    ...common,
    outfile: path.join(out, 'dist/bundle.js'),
    minify: true,
    alias: { 'three/addons': 'three/examples/jsm' },
    legalComments: 'none',
  });
  fs.copyFileSync(path.join(root, 'tools/index.gd.html'), path.join(out, 'index.html'));
  fs.copyFileSync(path.join(root, 'style.css'), path.join(out, 'style.css'));
  fs.copyFileSync(path.join(root, 'LICENSES.txt'), path.join(out, 'LICENSES.txt'));
  fs.cpSync(path.join(root, 'assets'), path.join(out, 'assets'), { recursive: true });
  console.log('built build/gd (GameDistribution)');
}
