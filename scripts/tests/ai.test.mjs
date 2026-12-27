import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync, readdirSync } from 'node:fs';
import test from 'node:test';
import { installTask, mountTask, mountPlatforms } from '../../components/ai/tasks.js';
import { diagnostics, environments, investigation } from '../../components/ai/diagnostics.js';
import { compose, defaults } from '../../components/install-wizard/commandGenerator.js';
import { METHODS, PLATFORMS } from '../../components/install-wizard/installConfig.js';

const origin = 'https://docs.example.org';
const root = new URL('../../build/', import.meta.url);
const read = file => readFileSync(new URL(file, root), 'utf8');

test('每篇文档只有一个 AI 菜单，Markdown 不包含交互按钮，MCP 教程进入索引', () => {
  const file = readdirSync(new URL('static/', root)).find(name => name.startsWith('search_index.zh.'));
  for (const { routePath } of JSON.parse(read('static/' + file))) {
    const path = routePath.slice(1) + (routePath.endsWith('/') ? 'index' : '');
    assert.equal(read(path + '.html').match(/class="zf-ai-menu /g)?.length, 1, path);
    assert.doesNotMatch(read(path + '.md'), /生成本文 AI 提示词|复制本文 Markdown|交给 AI 安装|交给 AI 升级|交给 AI 修改/);
  }
  assert.match(read('llms.txt'), /advanced\/mcp\.md/);
  assert.match(read('advanced/mcp.md'), /system_overview[\s\S]+logs_query/);
});

test('安装、排障和反向代理的文本版覆盖各环境，命令可解析', () => {
  const guide = read('install/guide.md');
  for (const { label } of PLATFORMS) {
    for (const action of ['全新安装', '更新版本']) assert(guide.includes('## ' + label + ' · ' + action));
  }
  for (const token of ['docker run -d', 'watchducker --cron', 'watchducker --once', 'mysql:8.4', 'postgres:16',
    'linux_amd64.tar.gz', 'linux_arm.tar.gz', 'windows_amd64.zip', 'FnDepot', 'Container Manager', 'install.sh update']) {
    assert(guide.includes(token), token);
  }
  assert.doesNotMatch(guide, /\)##|\[object Object\]|undefined/);
  for (const [, script] of guide.matchAll(/```bash\n([\s\S]*?)```/g)) execFileSync('bash', ['-n'], { input: script });
  const logs = read('question/start-fail.md');
  for (const { id } of environments) assert(logs.includes(diagnostics(id)), id);
  const nginx = read('question/nginx-proxy-config.md');
  for (const host of ['127.0.0.1:8080', '127.0.0.1:8899', 'zfile-pro:8080']) assert(nginx.includes(host));
});

test('部署任务复用环境和目录，两个数据库密码字段都只引用本地变量', () => {
  for (const database of ['mysql', 'postgres']) {
    const options = { ...defaults, withConfig: true, registry: 'beijing', port: '4751', password: 'Example-Secret-123',
      folders: [{ slot: 0, source: '/mnt/My photos', target: '/photos' }], database };
    const text = installTask(origin, { platform: 'docker', method: 'compose', options });
    assert(!text.includes(options.password));
    assert.equal(text.split('${ZFILE_DB_PASSWORD:?').length - 1, 2);
    assert(compose(options).includes(options.password));
    for (const piece of ['4751:8080', '/mnt/My photos:/photos', 'swr.cn-north-1', 'application.properties', 'compose.yaml']) assert(text.includes(piece));
  }
  for (const { id: platform } of PLATFORMS) {
    for (const { id: method } of METHODS[platform] || [{}]) {
      for (const update of [true, false]) {
        const text = installTask(origin, { platform, method, update, options: defaults, container: 'my-zfile', command: 'watchducker --once my-zfile', directory: '/srv/netdisk', arch: 'arm64' });
        assert(text.includes('platform=' + platform));
        assert.equal(text.includes('mode=update'), update);
        assert.doesNotMatch(text, /undefined|\[object Object\]/);
      }
    }
  }
});

test('挂载任务包含所有路径和回滚说明，排障限制输入并区分两种执行方式', () => {
  for (const { id: platform, label } of mountPlatforms) {
    const task = mountTask(origin, { platform, container: 'my-drive', mounts: [
      { host: '/srv/photos', target: '/data/images' }, { host: '/srv/music', target: '/data/audio' },
    ] });
    for (const token of [label, 'my-drive', '/srv/photos', '/data/images', '/srv/music', '/data/audio', '回滚']) assert(task.includes(token), token);
  }
  assert.equal(diagnostics('docker', { container: 'one;echo' }), '');
  assert.equal(diagnostics('fnos', { volume: '2;echo' }), '');
  assert.equal(investigation(origin, 'linux', '启动失败', '65536', {}, false), null);
  assert(diagnostics('linux', { directory: '~/my $(example)' }).includes("'my $(example)'"));
  for (const { id } of environments) {
    const own = investigation(origin, id, '502 错误', '8999', {}, false);
    const agent = investigation(origin, id, '502 错误', '8999', {}, true);
    assert.equal(own.checks, agent.checks);
    assert.match(own.prompt, /无法直接访问[\s\S]*127.0.0.1:8999[\s\S]*脱敏/);
    assert.match(agent.prompt, /只读检查[\s\S]*代理所在/);
    assert(!agent.prompt.includes('由我补充'));
    if (id !== 'windows') execFileSync('bash', ['-n'], { input: own.checks });
  }
});
