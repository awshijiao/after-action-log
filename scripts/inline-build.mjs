import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

const htmlPath = join('dist', 'index.html');
let html = await readFile(htmlPath, 'utf8');

const cssLinks = [...html.matchAll(/<link[^>]+rel="stylesheet"[^>]+href="([^"]+\.css)"[^>]*>/g)];
for (const match of cssLinks) {
  const file = join('dist', match[1].replace(/^\.\//, ''));
  const css = await readFile(file, 'utf8');
  html = html.replace(match[0], () => `<style>${css}</style>`);
}

const scripts = [...html.matchAll(/<script[^>]+type="module"[^>]+src="([^"]+\.js)"[^>]*><\/script>/g)];
for (const match of scripts) {
  const file = join('dist', match[1].replace(/^\.\//, ''));
  const js = await readFile(file, 'utf8');
  const safe = js.replace(/<\/script/gi, '<\\/script');
  html = html.replace(match[0], () => `<script type="module">${safe}</script>`);
}

html = html.replace(/<link[^>]+rel="modulepreload"[^>]*>/g, '');
await writeFile(htmlPath, html);
console.log(`内联完成：${cssLinks.length} 个样式，${scripts.length} 个脚本。`);
