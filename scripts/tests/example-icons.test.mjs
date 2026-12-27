import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import test from 'node:test';
import { storageIcon } from '../../components/storageIcons.js';

const read = path => readFileSync(new URL('../../build/' + path, import.meta.url), 'utf8');

test('存储源总览与子页标题使用同一份图标，Markdown 保留纯文本标题', () => {
  const overview = read('example/index.html');
  const pages = readdirSync(new URL('../../docs/example/', import.meta.url))
    .filter(file => /\.mdx?$/.test(file) && !file.startsWith('index.'));
  assert.equal(overview.match(/class="zf-storage-icon"/g).length, pages.length);
  for (const file of pages) {
    const slug = file.split('.')[0];
    const src = storageIcon(slug);
    const card = overview.split('<a ').find(link => link.includes('class="zf-card') && link.includes('href="/example/' + slug + '"'));
    assert(card?.split('</a>')[0].includes('src="' + src + '"'), slug);
    assert(read('example/' + slug + '.html').split('<h1 ')[1].split('</h1>')[0].includes('src="' + src + '"'), slug);
    assert(!read('example/' + slug + '.md').includes('/img/storage/'), slug);
    const svg = read(src.slice(1));
    assert(svg.includes('<svg'), slug);
    if (['ftp', 'sftp', 'smb', 'webdav', 'sharepoint', 'sharepoint-china', 'obs', 'minio', 'digitalocean', 'r2', 'oracle', 'b2'].includes(slug)) {
      assert.match(svg, /prefers-color-scheme:\s*dark/, slug);
    }
  }
});

test('使用 S3 协议的服务商分别展示自己的品牌图标', () => {
  for (const [slug, brand] of Object.entries({
    digitalocean: 'DigitalOcean', r2: 'Cloudflare', oracle: 'Oracle', b2: 'Backblaze',
  })) {
    const svg = read(storageIcon(slug).slice(1));
    assert(svg.includes(`<title>${brand}</title>`), slug);
  }
  assert.equal(storageIcon('s3'), '/img/storage/storage-s3.svg');
});
