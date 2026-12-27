import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import test from 'node:test';
import { execFileSync } from 'node:child_process';

const root = new URL('../../build/', import.meta.url);
const read = file => readFileSync(new URL(file, root), 'utf8');

test('llms.txt 收录每个正式文档，Markdown 和全文均可读取', () => {
  const file = readdirSync(new URL('static/', root)).find(name => name.startsWith('search_index.zh.'));
  const pages = JSON.parse(read('static/' + file));
  const index = read('llms.txt');
  const full = read('llms-full.txt');
  assert.match(index, /^# ZFile 文档\n\n> /);
  const links = [...index.matchAll(/^- \[.+?\]\((https?:\/\/[^)]+)\)/gm)].map(match => new URL(match[1]));
  const origin = links[0].origin;
  assert.equal(links.length, pages.length + 1);
  assert(links.every(link => link.origin === origin));
  const paths = new Set(links.map(link => link.pathname));
  assert(paths.has('/llms-full.txt'));
  for (const { routePath } of pages) {
    const path = routePath + (routePath.endsWith('/') ? 'index.md' : '.md');
    assert(paths.has(path), path);
    assert(read(path.slice(1)).trim().length > 25, path);
    assert(full.includes('url: ' + origin + path + '\n'), path);
  }
  assert.match(read('install/guide.md'), /platform=docker&method=compose/);
  assert.match(read('config/docker-folders.md'), /docker compose up -d/);
});

test('配置指南导出所有平台的路径与操作步骤，保留旧锚点', () => {
  const md = read('config/config-path.md');
  const html = read('config/config-path.html');
  for (const anchor of ['paths', 'edit', 'docker', 'package', 'nas']) assert(html.includes('id="' + anchor + '"'));
  for (const name of ['一键脚本', 'Docker', 'Linux', 'Windows', '群晖', '飞牛', '1Panel', '宝塔面板']) {
    assert(md.includes('## ' + name + ' · '), name);
  }
  assert.match(md, /SERVER_PORT=8080/);
  assert.match(md, /SPRING_SERVLET_MULTIPART_MAXFILESIZE=20MB/);
  assert.doesNotMatch(md, /SPRING_DATASOURCE|\/config\/config-db|\/install\/guide/);
  assert.doesNotMatch(read('config/docker-folders.md'), /（橙色）|（蓝色）/);
});

test('Docker 修改配置的两种方式均有完整示例，重建和恢复命令可通过 Bash 语法检查', () => {
  const md = read('config/config-path.md');
  const run = md.split('## Docker · docker run')[1].split('## Docker · Docker Compose')[0];
  const commands = [...run.matchAll(/```bash\n([\s\S]*?)\n```/g)].map(match => match[1]);
  for (const cmd of commands) execFileSync('bash', ['-n'], { input: cmd });
  const examples = commands.filter(cmd => cmd.includes('docker run -d'));
  assert.equal(examples.length, 2);
  assert.match(examples[0], /-v \/root\/zfile-pro\/application.properties:\/root\/application.properties/);
  assert.match(examples[1], /-e SPRING_SERVLET_MULTIPART_MAXFILESIZE=20MB/);
  assert.doesNotMatch(examples[1], /application.properties/);
  assert(run.indexOf('docker cp zfile-pro:') > 0);
  assert(run.indexOf('docker rename zfile-pro zfile-pro-old') > run.indexOf('docker cp zfile-pro:'));
  assert(run.includes('docker rename zfile-pro-old zfile-pro'));
  assert(md.includes('environment:\n  SPRING_SERVLET_MULTIPART_MAXFILESIZE: "20MB"'));
});

test('系统服务统一使用应用配置，宝塔只保留应用商店', () => {
  const md = read('config/config-path.md');
  assert.match(md, /install.sh status[\s\S]*安装目录[\s\S]*数据目录/);
  assert.doesNotMatch(md, /\.zfile-service\.properties|脚本注册|管理器注册为系统服务后.*不支持/);
  assert.match(md, /绝对路径.*application.properties/);
  for (const cmd of ['~\/install.sh', 'sudo ./bin/zfile-manager', '"ZFile 管理器.bat"']) {
    assert(md.includes(cmd + ' service restart'), cmd);
  }
  assert.match(read('question/systemd-config.md'), /backup\/service-paths-/);
  assert.doesNotMatch(md, /宝塔面板 · 手动安装|\/question\/systemd-config/);
  assert.doesNotMatch(read('install/guide.md'), /baota&method=manual|应用商店 \/ 手动安装/);
});
