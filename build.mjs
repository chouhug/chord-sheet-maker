// 用法：node build.mjs  →  dist/index.html（單檔，可直接用瀏覽器開啟）
import * as esbuild from 'esbuild';
import { compile } from 'tailwindcss';
import { readFileSync, writeFileSync, readdirSync, mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';

const require = createRequire(import.meta.url);
const js = (await esbuild.build({
  entryPoints: ['src/App.jsx'], bundle: true, minify: true, write: false, format: 'iife', jsx: 'automatic',
  define: { 'process.env.NODE_ENV': '"production"' }, nodePaths: (process.env.NODE_PATH || '').split(':').filter(Boolean),
})).outputFiles[0].text;

const compiler = await compile(readFileSync('src/styles.css', 'utf8'), {
  base: process.cwd(),
  loadStylesheet: async (id) => {
    const file = require.resolve(id === 'tailwindcss' ? 'tailwindcss/index.css' : id);
    return { path: file, base: path.dirname(file), content: readFileSync(file, 'utf8') };
  },
});
const candidates = new Set(readdirSync('src').filter((f) => f.endsWith('.jsx'))
  .flatMap((f) => readFileSync(`src/${f}`, 'utf8').split(/[\s"'`{}]+/)));
const css = compiler.build([...candidates]);

const html = `<!DOCTYPE html>
<html lang="zh-Hant">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>和弦簡譜製造器</title>
<style>${css}</style>
</head>
<body>
<div id="root"></div>
<script>${js.replace(/<\/script/gi, '<\\/script')}</script>
</body>
</html>`;
mkdirSync('dist', { recursive: true });
writeFileSync('dist/index.html', html);
writeFileSync('index.html', html); // GitHub Pages 用
console.log('dist/index.html', (html.length / 1024).toFixed(0), 'KB');
