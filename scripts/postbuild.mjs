import { readdir, readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';

// 本站是单语言站点，浏览器中的索引标识和本次生成的 JSON 必须一致。
const staticDir = 'build/static';
const files = await readdir(staticDir, { recursive: true });
const indexFile = files.find(file => /^search_index\.zh\.[a-f0-9]+\.json$/.test(file));
if (!indexFile) throw new Error('缺少中文搜索索引');
const index = await readFile(staticDir + '/' + indexFile);
const digest = createHash('sha256').update(index).digest('hex').slice(0, 8);
const refs = new Set();
for (const file of files.filter(file => file.endsWith('.js'))) {
  const script = await readFile(staticDir + '/' + file, 'utf8');
  for (const match of script.matchAll(/["']###zh["']\s*:\s*["']([a-f0-9]+)["']/g)) refs.add(match[1]);
}
if (refs.size !== 1 || !refs.has(digest) || indexFile !== 'search_index.zh.' + digest + '.json') {
  throw new Error('搜索脚本与本次生成的索引文件不匹配，请检查构建缓存');
}

// 部分中文字符恰好落在 SSR 分块边缘时，React 18 的输出会混入空字节。
for (const path of await readdir('build', { recursive: true })) {
  if (!path.endsWith('.html')) continue;
  const file = 'build/' + path;
  const html = await readFile(file, 'utf8');
  if (html.includes('\0')) await writeFile(file, html.replaceAll('\0', ''));
}
