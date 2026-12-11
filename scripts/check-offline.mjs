import { readFile, readdir } from 'node:fs/promises';
import { join, extname } from 'node:path';

const [, , target = 'src', packagePath = 'package.json', allowlistPath = 'scripts/allowlist.json', htmlPath = 'index.html', mode] = process.argv;
const isDist = mode === '--dist';

const pkg = JSON.parse(await readFile(packagePath, 'utf8'));
const allow = JSON.parse(await readFile(allowlistPath, 'utf8')).allow;
const deps = [...Object.keys(pkg.dependencies ?? {}), ...Object.keys(pkg.devDependencies ?? {})];

const failures = [];

const illegalDeps = deps.filter((d) => !allow.includes(d));
if (illegalDeps.length) failures.push(`依赖白名单越界：${illegalDeps.join(', ')}`);
else console.log(`依赖白名单通过：${deps.length} 个依赖。`);

const html = await readFile(htmlPath, 'utf8');
if (!/connect-src\s+'none'/.test(html)) failures.push('CSP 缺少 connect-src none');
else console.log('CSP 检查通过：connect-src none。');

const apiPattern = /\bfetch\s*\(|XMLHttpRequest|\bWebSocket\b|navigator\.sendBeacon\s*\(|\bEventSource\b|\bimport\s*\(/;
const remoteAssetPattern = /<(?:script|link|img|iframe)[^>]+(?:src|href)="https?:/i;
const urlPattern = /https?:\/\//;

async function filesIn(dir) {
  const entries = await readdir(dir, { withFileTypes: true });
  const out = [];
  for (const entry of entries) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) out.push(...await filesIn(full));
    else if (['.ts', '.tsx', '.js', '.mjs', '.html', '.css'].includes(extname(entry.name))) out.push(full);
  }
  return out;
}

const files = isDist ? await filesIn(target) : await filesIn(target);
for (const file of files) {
  const text = await readFile(file, 'utf8');
  if (apiPattern.test(text)) failures.push(`${file} 含被禁止的网络 API`);
  if (isDist) {
    if (remoteAssetPattern.test(text)) failures.push(`${file} 含远程资源引用`);
  } else if (urlPattern.test(text)) {
    failures.push(`${file} 含 http(s) 链接`);
  }
}

if (failures.length === 0) {
  console.log(`零网络检查通过：扫描 ${files.length} 个文件（${isDist ? '构建产物' : '源码'}）。`);
} else {
  console.error('零网络检查失败：');
  for (const f of failures) console.error(` - ${f}`);
  process.exit(1);
}
