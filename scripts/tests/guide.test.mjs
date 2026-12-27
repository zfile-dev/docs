import assert from 'node:assert/strict';
import test from 'node:test';
import { execFileSync } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import { compose, defaults, dockerRun, linuxInstall, nextFolder, pathsForRoot, validate } from '../../components/install-wizard/commandGenerator.js';
import { METHODS, PLATFORMS, selectionFromUrl } from '../../components/install-wizard/installConfig.js';
import { legacyTarget } from '../../docs/public/script/legacy.js';

const url = (path) => new URL(path, 'https://docs.example.org');
const history = JSON.parse(readFileSync(new URL('./history.json', import.meta.url)));

test('浏览器解析旧锚点并保留查询参数，普通路径交给 Nginx', () => {
  for (const path of ['/#/install', '/zfile/#/question?id=reset-pwd', '/config/docker.html#cache',
    '/advanced/?from=client#google-drive-api', '/question#reset-pwd']) {
    assert.equal(legacyTarget(url(path)), history[path], path);
  }
  assert.equal(legacyTarget(url('/install/guide?platform=docker&mode=update#config')), '/install/guide?platform=docker&mode=update');
  for (const target of Object.values(history)) assert.equal(legacyTarget(url(target)), null, target);
  for (const path of ['/bad%zz', '/features', '/install/os-1panel/', '/changelog/pro']) {
    assert.equal(legacyTarget(url(path)), null, path);
  }
});

test('更新检测的版本号和日期与更新日志的最新正式版本一致', () => {
  const { schemaVersion, latestVersion, releaseDate } = JSON.parse(
    readFileSync(new URL('../../build/update/latest.json', import.meta.url))
  );
  assert.equal(schemaVersion, 1);
  const changelog = readFileSync(new URL('../../docs/changelog.mdx', import.meta.url), 'utf8');
  const latest = changelog.match(/^## (\d+\.\d+\.\d+)\((\d{4}-\d{2}-\d{2})\)$/m);
  assert(latest, '未找到正式版本标题');
  assert.equal(latestVersion, latest[1]);
  assert.equal(releaseDate, latest[2]);
});

test('历史地址的目标页面和指定章节存在', () => {
  for (const [key, expected] of Object.entries(history)) {
    const target = url(expected);
    const path = target.pathname.replace(/\/$/, '');
    const file = ['','/example','/ad'].includes(path) ? path + '/index.html' :
      (path.endsWith('.json') || path.endsWith('.sh')) ? path : path + '.html';
    const html = readFileSync(new URL('../../build' + file, import.meta.url), 'utf8');
    assert(!html.includes('\0'), key);
    if (target.hash && !target.hash.includes('=')) assert(html.includes('id="' + target.hash.slice(1) + '"'), key);
  }
});

test('搜索索引覆盖每个安装选项和更新入口，链接能还原对应方式', () => {
  const dir = new URL('../../build/static/', import.meta.url);
  const file = readdirSync(dir).find(name => name.startsWith('search_index.zh.'));
  const pages = JSON.parse(readFileSync(new URL(file, dir)));
  const guide = pages.find(page => page.routePath === '/install/guide');
  const links = new Set(guide.toc.map(heading => heading.id));
  for (const { id } of PLATFORMS) {
    for (const choice of METHODS[id] || [null]) {
      const hash = 'platform=' + id + (choice ? '&method=' + choice.id : '');
      assert(links.has(hash), hash);
      const selection = selectionFromUrl(url('/install/guide#' + hash));
      assert.equal(selection.platform, id);
      assert.equal(selection.method, choice?.id);
    }
  }
  assert(links.has('mode=update') && links.has('mode=install'));
  assert(pages.every(page => !/<(?:InstallWizard|ConfigPathGuide|ConfigPathTable|PackageDownload|DeployCommand|NginxConfigBuilder|DockerFolderGuide)\b/.test(page.content)));
});

test('只按链接选择安装环境和方式，无参数时使用默认值', () => {
  for (const [suffix, platform, method, mode = 'install'] of [
    ['#edition=os&platform=onepanel', 'onepanel', 'store'],
    ['?platform=1panel', 'onepanel', 'store'],
    ['?platform=baota&method=manual', 'baota', 'store'],
    ['?platform=synology#dsm-upload', 'synology', 'manual'],
    ['?platform=fnos#fnos-add-fndepot-source', 'fnos', 'fndepot'],
    ['#dsm-update-from-source', 'synology', 'source', 'update'],
    ['#mode=update', 'script', undefined, 'update'],
    ['#platform=onepanel&method=compose', 'onepanel', 'store'],
    ['?mode=update&platform=fnos&method=manual', 'fnos', 'manual', 'update'],
    ['?platform=linux', 'linux', undefined],
    ['?platform=unknown', 'script', undefined],
    ['', 'script', undefined],
  ]) assert.deepEqual(selectionFromUrl(url('/install/guide' + suffix)), { platform, method, mode });
});

test('Docker 和 Compose 默认只挂载运行所需的目录和套接字，用户文件单独选择', () => {
  for (const generate of [dockerRun, compose]) {
    const cmd = generate(defaults);
    for (const mount of ['db','logs','cache']) assert(cmd.includes(':/root/.zfile-v4/' + mount));
    assert(!cmd.includes('/root/zfile-pro/file'));
    assert.equal(cmd.split('/root/zfile-pro/').length - 1, 4);
    const selected = { ...defaults, folders: [{ ...nextFolder([]), source: '/srv/photos', target: '/srv/photos' }] };
    const changed = generate({ ...selected, ...pathsForRoot('/opt/app') });
    assert(changed.includes('/opt/app/db:/root/.zfile-v4/db'));
    assert(changed.includes('/srv/photos:/srv/photos'));
    assert(!changed.replace('/var/run/docker.sock:/var/run/docker.sock:ro', '').includes(':ro'));
    assert(!generate({ ...selected, folders: [] }).includes('/srv/photos'));
    assert(cmd.includes('/root/zfile-pro/tus:/tmp/tus'));
    assert(generate({ ...defaults, uploadDir: '/mnt/temp' }).includes('/mnt/temp:/tmp/tus'));
    assert.equal(cmd.split('/var/run/docker.sock:/var/run/docker.sock:ro').length, 2);
    assert(!cmd.includes('application.properties'));
    const custom = generate({ ...defaults, port: '9090', withConfig: true, folders: [] });
    assert(!custom.includes(':/data/file'));
    assert(custom.includes('9090:8080'));
    assert(custom.includes('/var/run/docker.sock:/var/run/docker.sock:ro'));
    assert(custom.includes(':/root/application.properties'));
  }
});

test('添加多个文件夹时路径独立，删除中间行不会改变其他存储源路径', () => {
  const folders = [{ ...nextFolder([]), source: '/srv/docs', target: '/srv/docs' }];
  folders.push({ ...nextFolder(folders), source: '/srv/photos', target: '/data/photos' });
  folders.push({ ...nextFolder(folders), source: '/srv/media', target: '/data/file-3' });
  for (const generate of [dockerRun, compose]) {
    assert(generate({ ...defaults, folders }).includes('/srv/photos:/data/photos'));
    const subset = [folders[0], folders[2]];
    const cmd = generate({ ...defaults, folders: subset });
    assert(!cmd.includes('/data/photos'));
    assert(cmd.includes('/srv/media:/data/file-3'));
    assert.equal(nextFolder(subset).slot, 1);
    assert.match(validate({ ...defaults, folders: [nextFolder([])] }), /第 1 行/);
    assert.throws(() => generate({ ...defaults, folders: [folders[0], folders[0]] }));
    for (const target of ['/tmp/tus', '/root/.zfile-v4/db', '/var/run/docker.sock', '/srv/docs/photos']) {
      assert.throws(() => generate({ ...defaults, folders: [folders[0], { ...folders[1], target }] }));
    }
  }
});

test('挂载路径按字面值传递，非法端口和目录不生成可执行命令', () => {
  const first = source => [{ slot: 0, source, target: source }];
  const settings = { ...defaults, folders: first("/srv/files '2026; echo changed") };
  const shell = dockerRun(settings);
  const args = execFileSync('bash', ['-c', 'docker() { printf "%s\\n" "$@"; }\n' + shell], { encoding: 'utf8' });
  assert(args.split('\n').includes(settings.folders[0].source + ':' + settings.folders[0].target));
  assert(compose(settings).includes("/srv/files ''2026; echo changed"));
  for (const source of ['/', '../foo', '/srv/$USER', '/srv\nx', '/srv/../root', '/srv/photos:ro',
    defaults.dbDir, defaults.uploadDir, '/root/zfile-pro', '/var/run', '/var/run/docker.sock']) {
    const opts = { ...defaults, folders: first(source) };
    assert(validate(opts));
    assert.throws(() => dockerRun(opts));
    assert.throws(() => compose(opts));
  }
  for (const port of ['80;exit', '65536', '0']) assert.throws(() => compose({ ...defaults, port }));
});

test('清理后的文档入口不进入站内搜索', () => {
  const dir = new URL('../../build/static/', import.meta.url);
  const file = readdirSync(dir).find(name => name.startsWith('search_index.zh.'));
  const paths = JSON.parse(readFileSync(new URL(file, dir))).map(page => page.routePath);
  assert(paths.includes('/example/local') && !paths.includes('/install/first-run'));
  for (const path of ['/features', '/config/docker', '/question/cat-current-version', '/install/first-run']) {
    assert(!paths.includes(path));
  }
});

test('MySQL 先通过健康检查，Linux 使用管理器启动', () => {
  const s = compose({ ...defaults, mysql:true, password:'Example-Input-1234' });
  assert(s.includes('condition: service_healthy'));
  assert(s.includes('/var/lib/mysql'));
  assert(!s.includes('3306:3306'));
  assert(linuxInstall('arm64').includes('linux_arm.tar.gz'));
  assert(linuxInstall('amd64').includes('./bin/start.sh'));
});
