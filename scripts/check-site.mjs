// 对构建后的 HTTP 站点执行真实导航。使用已安装的 Playwright 和 Chromium。
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_CORE || 'playwright-core');
const origin = new URL(process.argv[2] || 'http://localhost:3002').origin;
const history = JSON.parse(readFileSync(new URL('./tests/history.json', import.meta.url)));
const errors = [];
const browser = await chromium.launch();
const context = await browser.newContext({ locale: 'zh-CN' });
context.on('page', (page) => {
  page.on('pageerror', error => errors.push([new URL(page.url()).pathname, error.message.slice(0, 100)]));
  page.on('response', response => {
    const url = new URL(response.url());
    if (url.origin === origin && url.pathname.startsWith('/static/') && response.status() >= 400) {
      errors.push([url.pathname, response.status()]);
    }
  });
});
const selected = (page, label) => page.getByRole('group', { name: label, exact: true }).locator('button[aria-pressed="true"]');

async function checkPath(page, path) {
  if (path === '/install.sh' || path === '/update/latest.json') {
    const response = await context.request.get(origin + path);
    assert.equal(response.status(), 200);
    if (path.endsWith('.sh')) assert.match(await response.text(), /^#!\/bin\/bash/);
    else assert.equal((await response.json()).schemaVersion, 1);
    return;
  }
  const url = new URL(path, origin);
  const to = new URL(history[path], origin);
  await page.goto('about:blank');
  const response = await page.goto(url.href, { waitUntil: 'commit', timeout: 30000 });
  if (response && response.status() >= 400) throw new Error('HTTP ' + response.status());
  await page.waitForURL(to.href, { waitUntil: 'domcontentloaded', timeout: 12000 });
  await page.locator('main h1').first().waitFor({ timeout: 9000 });
  if (to.hash && !to.hash.includes('=')) {
    await page.locator('[id="' + decodeURIComponent(to.hash.slice(1)) + '"]').first().waitFor({ timeout: 5000 });
  }
  if (to.pathname === '/install/guide') {
    await page.locator('.zf-guide').waitFor();
    if (to.searchParams.has('platform')) {
      const { PLATFORMS } = await import('../components/install-wizard/installConfig.js');
      const label = PLATFORMS.find(item => item.id === to.searchParams.get('platform')).label;
      await selected(page, '安装环境').filter({ hasText: label }).waitFor({ timeout: 4500 });
    }
  }
  assert(!/404|找不到页面/.test(await page.title()));
}

async function verifyHistory() {
  const pending = Object.keys(history);
  await Promise.all([0, 1, 2].map(async () => {
    const page = await context.newPage();
    while (pending.length) {
      const path = pending.shift();
      try {
        await checkPath(page, path);
      } catch (e) {
        errors.push([path, e.message.split('\n')[0].slice(0, 100), page.url().slice(origin.length)]);
      }
    }
    await page.close();
  }));
  console.log('历史地址', Object.keys(history).length, '问题', errors.length);
}

async function checkWizard(width) {
  const page = await context.newPage();
  page.setDefaultTimeout(8000);
  await page.setViewportSize({ width, height: width > 700 ? 900 : 800 });
  const goto = async (path) => {
    await page.goto(origin + path);
    if (path.startsWith('/install/guide')) await page.locator('.zf-guide').waitFor();
  };
  const click = async (group, label) => {
    const el = page.getByRole('group', { name: group, exact: true }).getByRole('button').filter({ hasText: label }).first();
    await el.click();
    await page.getByRole('group', { name: group, exact: true }).locator('button[aria-pressed=true]').filter({ hasText: label }).first().waitFor();
  };
  try {
    await goto('/');
    assert.equal(await page.locator('main h1').count(), 1);
    if (width === 1440) {
      await page.locator('.rp-search-button').first().click();
      await page.locator('input:visible').first().fill('宿主机');
      await page.locator('a[href*="/config/docker-folders"]:visible').filter({ hasText: '让 ZFile 访问宿主机目录' }).first().waitFor();
      await page.locator('input:visible').first().fill('1Panel');
      await page.locator('a[href*="install/guide#platform=onepanel&method=store"]:visible').first().click();
      await selected(page, '安装环境').filter({ hasText: '1Panel' }).waitFor();
      assert.equal(await page.locator('.zf-method').count(), 0);
      await goto('/');
    }
    assert.equal(await page.locator('a:is([href="/config/docker"],[href="/features"],[href="/question/cat-current-version"])').count(), 0);
    assert.equal(await page.locator('.zf-start-grid a').count(), 8);
    assert(await page.locator('.zf-start-grid a').last().evaluate(el => el.getBoundingClientRect().bottom <= innerHeight));
    await page.locator('.zf-start-grid a').filter({ hasText: '飞牛' }).click();
    await page.locator('.zf-method').waitFor();
    for (const [platform, methods] of Object.entries({
      '飞牛': ['应用中心', 'FnDepot'], '群晖': ['套件来源', '手动上传', 'Docker'],
      '1Panel': ['应用商店'], '宝塔面板': ['应用商店'],
    })) {
      await click('安装环境', platform);
      const hasMethodChoice = methods.length > 1;
      if (hasMethodChoice) {
        const box = await page.locator('.zf-method').boundingBox();
        assert(box.y + box.height <= page.viewportSize().height, platform + '的方式在屏外');
      } else {
        assert.equal(await page.locator('.zf-method').count(), 0);
      }
      for (const method of methods) {
        if (hasMethodChoice) await click('安装方式', method);
        if (method === '应用商店') {
          assert.match(await page.locator('.zf-folder-note').innerText(), /\/data\/photos/);
          const panel = platform === '1Panel' ? 'onepanel' : 'baota';
          assert.equal(await page.locator('.zf-method a').count(), 0);
          if (panel === 'baota') {
            await click('访问方式', '直接绑定域名');
            await page.locator('.zf-guide img[src$="/bind.webp"]').waitFor();
            assert.match(await page.locator('.zf-guide').innerText(), /取消勾选「允许外部访问」/);
            assert.equal(await page.locator('.zf-guide img[src$="/02-config.webp"]').count(), 0);
            await click('访问方式', 'IP 和端口');
            await page.locator('.zf-guide img[src$="/02-config.webp"]').waitFor();
            assert.equal(await page.locator('.zf-guide img[src$="/bind.webp"]').count(), 0);
          }
          const domain = page.locator('.zf-guide a[href="/config/' + panel + '-domain"]').first();
          const path = '/config/' + panel + '-domain';
          assert.equal(await domain.getAttribute('href'), path);
          await domain.click();
          await page.waitForURL(origin + path);
          const sections = panel === 'onepanel'
            ? ['prepare', 'proxy', 'free', 'https', 'check']
            : ['prepare', 'bind', 'manage', 'manual', 'https', 'free', 'import'];
          for (const section of sections) {
            await page.locator('main #' + section).waitFor();
          }
          const photos = page.locator('main img[src^="/img/install/"]');
          const required = panel === 'onepanel'
            ? ['domain', 'https', 'https-import', 'free']
            : ['bind', 'bound', 'add-domain', 'manual-proxy', 'ssl-entry', 'free', 'https'];
          for (const name of required) {
            assert.equal(await page.locator('main img[src$="/' + name + '.webp"]').count(), 1, name);
          }
          await photos.evaluateAll(images => Promise.all(images.map(img => {
            img.loading = 'eager';
            return img.decode();
          })));
          assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
          await page.goBack();
          await selected(page, '安装环境').filter({ hasText: platform }).waitFor();
          if (hasMethodChoice) await selected(page, '安装方式').filter({ hasText: method }).waitFor();
          await page.locator('.zf-folder-note a').click();
          await page.waitForURL(origin + '/config/docker-folders#' + panel);
          await page.locator('main #' + panel).waitFor();
          await page.goBack();
          if (hasMethodChoice) await selected(page, '安装方式').filter({ hasText: method }).waitFor();
        }
        assert((await page.locator('.zf-guide').innerText()).length > 60, platform + method);
        assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
        await click('安装模式', '更新版本');
        assert.equal(await page.locator('.zf-folder-note').count(), 0);
        assert((await page.locator('.zf-guide').innerText()).length > 22);
        await click('安装模式', '全新安装');
      }
    }
    await click('安装环境', 'Docker');
    await click('安装方式', 'Docker Compose');
    const command = page.locator('.zf-guide pre').filter({ hasText: 'docker.sock' }).first();
    const contains = value => command.filter({ hasText: value }).waitFor();
    const fileRow = n => page.getByLabel('宿主机目录 ' + n, { exact: true });
    const selectOption = (name, label) => page.getByRole('radiogroup', { name, exact: true })
      .getByRole('radio', { name: label, exact: true }).check();
    const add = () => page.getByRole('button', { name: '添加目录', exact: true }).click();
    const remove = n => page.getByRole('button', { name: '移除目录 ' + n, exact: true }).click();
    await contains('/var/run/docker.sock:/var/run/docker.sock:ro');
    assert.equal(await page.locator('.zf-deploy').getByText(/docker[.]sock/).count(), 0);
    await selectOption('镜像来源', '北京镜像');
    await contains('swr.cn-north-1');
    await page.getByLabel('宿主机端口').fill('8088');
    await page.locator('.zf-port').filter({ hasText: '服务器地址:8088' }).waitFor();
    await page.locator('.zf-advanced summary').click();
    assert.equal(await fileRow(1).count(), 0);
    assert(!(await command.innerText()).includes('/root/zfile-pro/file'));
    await selectOption('访问本地文件', '需要');
    assert.equal(await fileRow(1).inputValue(), '');
    await page.locator('.zf-form-hint').waitFor();
    assert.equal(await page.locator('.zf-guide pre').count(), 0);
    await fileRow(1).fill('/srv/photos');
    await page.getByLabel('部署目录', { exact: true }).fill('/opt/app');
    await contains('/opt/app/db:/root/.zfile-v4/db');
    await page.getByLabel('上传临时目录', { exact: true }).fill('/disk/cache');
    await contains('/disk/cache:/tmp/tus');
    await contains('/srv/photos:/srv/photos');
    await add();
    await page.locator('.zf-guide [role=alert]').waitFor();
    assert.equal(await page.locator('.zf-guide pre').count(), 0);
    await fileRow(2).fill('/srv/travel');
    await contains('/srv/travel:/srv/travel');
    await page.getByLabel('ZFile 容器内路径 2', { exact: true }).fill('/data/photos');
    await page.locator('.zf-mapping-warning').waitFor();
    await contains('/srv/travel:/data/photos');
    await selectOption('访问本地文件', '不需要');
    assert.equal(await fileRow(1).count(), 0);
    assert.doesNotMatch(await command.innerText(), /srv\/(photos|travel)|data\/photos/);
    await selectOption('访问本地文件', '需要');
    assert.equal(await fileRow(1).inputValue(), '');
    assert.equal(await fileRow(2).count(), 0);
    await fileRow(1).fill('/srv/photos');
    await add();
    await fileRow(2).fill('/srv/travel');
    await page.getByLabel('ZFile 容器内路径 2', { exact: true }).fill('/data/photos');
    await add();
    await fileRow(3).fill('/srv/videos');
    await remove(2);
    await contains('/srv/videos:/srv/videos');
    assert(!(await command.innerText()).includes('/srv/travel'));
    await page.getByRole('button', { name: '撤销', exact: true }).click();
    await contains('/srv/travel:/data/photos');
    await remove(3);
    await remove(2);
    await page.locator('.zf-next a').first().click();
    await page.waitForURL(origin + '/example/');
    await page.locator('main a[href="/example/local"]').first().click();
    await page.waitForURL(origin + '/example/local');
    await page.locator('main h1').filter({ hasText: '本地存储' }).waitFor();
    await page.goBack();
    await page.waitForURL(origin + '/example/');
    await page.goBack();
    await page.locator('.zf-guide').waitFor();
    assert.equal(await page.getByLabel('宿主机端口').inputValue(), '8080');
    assert.equal(await fileRow(1).count(), 0);
    await page.getByLabel('宿主机端口').fill('88888');
    await page.locator('.zf-guide [role=alert]').waitFor();
    await page.getByLabel('宿主机端口').fill('8080');
    await selectOption('数据库', 'MySQL 8.4');
    await contains('mysql:8.4');
    const stored = await page.evaluate(() => [Object.keys(sessionStorage), Object.keys(localStorage)]);
    assert.deepEqual(stored, [[], []]);
    await click('安装方式', 'docker run');
    await contains('/var/run/docker.sock:/var/run/docker.sock:ro');
    assert(!(await command.innerText()).includes('mysql:8.4'));
    await selectOption('访问本地文件', '需要');
    await fileRow(1).fill('/mnt/media');
    await contains('/mnt/media:/mnt/media');
    await remove(1);
    assert(!(await command.innerText()).includes('/mnt/media'));
    await page.getByRole('button', { name: '撤销', exact: true }).click();
    await contains('/mnt/media:/mnt/media');
    await page.getByRole('button', { name: '恢复默认' }).click();
    assert.equal(await fileRow(1).count(), 0);
    assert.doesNotMatch(await command.innerText(), /mnt\/media|zfile-pro\/file/);
    await click('安装模式', '更新版本');
    assert.equal(await page.locator('.zf-method').count(), 0);
    assert.equal(await page.locator('.zf-folder-note, .zf-deploy').count(), 0);
    const guide = await page.locator('.zf-guide').innerText();
    assert.doesNotMatch(guide, /重建|宿主机|docker (inspect|rename)/);
    assert(guide.includes('watchducker --once zfile-pro'));
    await page.locator('.zf-code-highlight').first().waitFor();
    assert.equal(await page.locator('.zf-code-highlight').count(), 1);
    await page.getByLabel('容器名', { exact: true }).fill('my-zfile');
    await page.locator('.zf-guide').filter({ hasText: 'watchducker --once my-zfile' }).waitFor();
    await page.locator('.zf-code-highlight').filter({ hasText: 'my-zfile' }).first().waitFor();
    await selectOption('Docker 更新模式', '每天自动更新');
    const hourInput = page.getByLabel('更新小时', { exact: true });
    await hourInput.fill('29');
    assert.equal(await hourInput.inputValue(), '23');
    await hourInput.fill('-5');
    assert.equal(await hourInput.inputValue(), '0');
    await hourInput.fill('4');
    await page.locator('.zf-guide').filter({ hasText: 'watchducker --cron "0 4 * * *" my-zfile' }).waitFor();
    await page.locator('.zf-code-highlight').filter({ hasText: 'my-zfile' }).first().waitFor();
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await click('安装环境', 'Linux');
    await page.getByLabel('安装目录', { exact: true }).fill('/opt/zfile');
    await page.locator('.zf-guide').filter({ hasText: "cd '/opt/zfile' && ./bin/update.sh --check" }).waitFor();
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await click('安装环境', 'Windows');
    assert.equal(await page.locator('.zf-install-steps section').count(), 2);
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await goto('/question/reset-password');
    await page.getByLabel('容器名', { exact: true }).fill('custom-zfile');
    await page.locator('main').filter({ hasText: 'docker exec -it custom-zfile /root/zfile-pro reset-admin' }).waitFor();
    await page.getByRole('tab', { name: '一键脚本' }).click();
    await page.locator('main').filter({ hasText: '~/install.sh reset-admin' }).waitFor();
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await goto('/question/nginx-proxy-config');
    await page.getByRole('radiogroup', { name: '部署场景', exact: true }).getByRole('radio', { name: '群晖 / 飞牛 (:8899)', exact: true }).check();
    await page.locator('main').filter({ hasText: 'proxy_pass http://127.0.0.1:8899;' }).waitFor();
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await goto('/config/config-path');
    const paths = page.locator('.zf-path-guide');
    assert.equal(await page.locator('.zf-path-table').count(), 0);
    const serviceGroup = paths.getByRole('group', { name: '系统服务注册状态' });
    assert.equal(await paths.locator('.zf-locations').count(), 0);
    assert.equal(await serviceGroup.getByRole('button').count(), 2);
    await click('系统服务注册状态', '已注册');
    assert.match(await paths.innerText(), /install.sh status[\s\S]*安装目录[\s\S]*数据目录[\s\S]*install.sh service restart/);
    assert.doesNotMatch(await paths.innerText(), /\.zfile-service\.properties/);
    await click('系统服务注册状态', '未注册');
    assert.match(await paths.innerText(), /~\/install.sh restart/);
    for (const [env, method, path, action] of [
      ['一键脚本', 'Docker Compose', '~/docker/zfile-pro/docker-compose.yml', './application.properties:/root/application.properties'],
      ['Docker', 'docker run', '/root/zfile-pro/db/', '-v /root/zfile-pro/application.properties:/root/application.properties'],
      ['Docker', 'Docker Compose', '/tmp/tus', 'docker compose up -d'],
      ['Linux', null, '~/.zfile-v4/logs/', './bin/restart.sh'],
      ['Windows', null, '%USERPROFILE%', 'ZFile 管理器.bat'],
      ['群晖', 'DSM 套件', '/var/packages/ZFilePro/etc/application.properties', '套件中心'],
      ['群晖', 'Container Manager', '/volume1/docker/zfile/db/', '重新构建项目'],
      ['飞牛', null, '/vol<编号>/@appconf/', '应用中心'],
      ['1Panel', null, '/opt/1panel/apps/zfile/zfile/data/', '编辑 compose 文件'],
      ['宝塔', null, '/www/dk_project/dk_app/zfile/zfile/', '容器编排'],
    ]) {
      await click('安装环境', env);
      if (method) await click('安装方式', method);
      if (env === 'Linux' || env === 'Windows') {
        assert.equal(await paths.locator('.zf-locations').count(), 0);
        assert.match(await paths.innerText(), /service status/);
        await click('系统服务注册状态', '已注册');
        const registered = await paths.innerText();
        assert.match(registered, /application.properties[\s\S]*zfile.db.path[\s\S]*zfile.log.path/);
        assert.match(registered, /service restart/);
        assert.match(registered, /service stop/);
        assert(!registered.includes('.zfile-service.properties'));
        assert.equal(await paths.locator('a[href*="systemd-config"]').count(), 0);
        await click('系统服务注册状态', '未注册');
      } else {
        assert.equal(await serviceGroup.count(), 0);
      }
      if (env === '宝塔') assert.equal(await page.getByRole('group', { name: '安装方式' }).count(), 0);
      await paths.filter({ hasText: path }).filter({ hasText: action }).waitFor();
      assert.equal(await paths.locator('a[href*="/install/guide"],a[href*="/config/config-db"]').count(), 0);
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    }
    await goto('/config/config-path#docker');
    await selected(page, '安装环境').filter({ hasText: 'Docker' }).waitFor();
    assert.equal(await paths.locator('.zf-config-options strong').count(), 2);
    assert.equal(await paths.locator('details').count(), 0);
    await paths.locator('#config-env').waitFor();
    await paths.locator('pre').filter({ hasText: '-e SPRING_SERVLET_MULTIPART_MAXFILESIZE=20MB' }).first().waitFor();
    assert.equal(await paths.locator('.zf-rebuild > li').count(), 5);
    await paths.locator('pre').filter({ hasText: 'docker rename zfile-pro zfile-pro-old' }).waitFor();
    await click('安装方式', 'Docker Compose');
    await paths.locator('pre').filter({ hasText: 'SPRING_SERVLET_MULTIPART_MAXFILESIZE: "20MB"' }).waitFor();
    assert.equal(await paths.locator('.zf-rebuild').count(), 0);
    await goto('/question/backup');
    await page.getByRole('tab', { name: '群晖 / 飞牛' }).click();
    assert.equal(await page.locator('.zf-path-table tbody tr').count(), 2);
    await goto('/config/docker-folders?mapped=1#baota');
    await page.getByRole('tab', { name: '宝塔应用商店', selected: true }).waitFor();
    assert.equal(await page.locator('.zf-map-heading').innerText(), '为什么需要配置才能访问');
    assert.equal(await page.locator('.zf-fs-root').count(), 2);
    await page.locator('.zf-fs-missing').waitFor();
    assert.equal(await page.locator('.zf-fs-container .zf-fs-file').count(), 0);
    const bridge = page.getByRole('group', { name: '目录映射演示' });
    assert.match(await bridge.innerText(), /未配置/);
    assert.equal(await bridge.locator('code').count(), 0);
    await bridge.getByRole('button', { name: '添加映射' }).click();
    assert.match(await bridge.innerText(), /已配置/);
    await page.locator('.zf-fs-container .zf-fs-file').waitFor();
    await page.getByLabel('宿主机目录 1', { exact: true }).fill('/mnt/movies');
    await page.getByLabel('ZFile 容器内路径 1', { exact: true }).fill('/data/movies');
    await page.getByRole('button', { name: '添加目录', exact: true }).click();
    await page.getByLabel('宿主机目录 2', { exact: true }).fill('/mnt/music');
    await page.locator('main').filter({ hasText: '- /mnt/movies:/data/movies' }).waitFor();
    await page.locator('main').filter({ hasText: '- /mnt/music:/mnt/music' }).waitFor();
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    assert.equal(await page.locator('.zf-mount-editor input[type=checkbox]').count(), 0);
    assert.equal(await bridge.getByRole('button').count(), 1);
    assert.doesNotMatch(await page.locator('.zf-folder-guide').innerText(), /:ro|全新安装可用安装向导|只读挂载/);
    for (const panel of ['宝塔应用商店', '1Panel 应用商店']) {
      await page.getByRole('tab', { name: panel }).click();
      assert.equal(await page.locator('.zf-fs-bridge code').textContent(), '/mnt/movies:/data/movies');
      assert.deepEqual(await page.locator('.zf-volume-preview mark').allTextContents(),
        ['  - /mnt/movies:/data/movies', '  - /mnt/music:/mnt/music']);
      assert.deepEqual(await page.locator('.zf-storage-preview code').allTextContents(), ['/data/movies', '/mnt/music']);
    }
    assert.equal(await page.locator('.zf-fs-container .zf-fs-path').textContent(), '/data/movies');
    assert.deepEqual(await page.locator('.zf-map-explanation code').allTextContents(), ['/mnt/movies', '/data/movies']);
    assert.match(await page.locator('.zf-map-explanation').innerText(), /冒号左侧[\s\S]*冒号右侧/);
    assert.doesNotMatch(await page.locator('.zf-map-explanation').innerText(), /橙色|蓝色/);
    await bridge.getByRole('button', { name: '移除映射' }).click();
    assert.doesNotMatch(await bridge.innerText(), /movies|music/);
    assert.equal(await page.getByLabel('宿主机目录 1', { exact: true }).inputValue(), '/mnt/movies');
    await page.locator('.zf-fs-missing').waitFor();
    await page.getByLabel('宿主机目录 1', { exact: true }).fill('');
    await page.locator('.zf-mount-editor [role=alert]').waitFor();
    assert.equal(await page.locator('.zf-volume-preview').count(), 0);
    await goto('/config/docker-folders');
    await bridge.getByRole('button', { name: '添加映射' }).click();
    await page.getByRole('tab', { name: 'docker run' }).click();
    await page.getByLabel('宿主机目录 1', { exact: true }).fill('/mnt/custom');
    assert.equal(page.url(), origin + '/config/docker-folders');
    await page.reload();
    await page.locator('.zf-fs-missing').waitFor();
    await page.getByRole('tab', { name: '1Panel 应用商店', selected: true }).waitFor();
    assert.equal(await page.getByLabel('宿主机目录 1', { exact: true }).inputValue(), '/srv/photos');
    await goto('/install/guide#edition=os&platform=onepanel');
    assert.match(await selected(page, '安装环境').innerText(), /1Panel/);
    await goto('/install/guide?platform=fnos#fnos-add-fndepot-source');
    await page.locator('#fnos-add-fndepot-source').waitFor();
    await click('安装方式', '应用中心');
    await click('安装方式', 'FnDepot');
    await page.locator('.zf-shot-open').first().click();
    await page.locator('dialog[open] img').waitFor();
    await page.keyboard.press('Escape');
    await page.locator('dialog[open]').waitFor({ state: 'hidden' });
    await page.reload();
    await page.locator('#fnos-add-fndepot-source').waitFor();
    assert.equal(await page.locator('#fnos-manual').count(), 0);
    for (const method of ['FnDepot', '手动上传', '应用中心', '套件来源']) {
      if (method !== 'FnDepot') {
        const platform = method === '应用中心' ? 'fnos' : 'synology';
        const key = method === '套件来源' ? 'source' : 'manual';
        await goto('/install/guide?platform=' + platform + '&method=' + key);
      }
      await selected(page, '安装方式').filter({ hasText: method }).waitFor();
      await page.locator('.zf-guide a[href*="mode=update"]').first().click();
      await selected(page, '安装模式').filter({ hasText: '更新版本' }).waitFor();
      await selected(page, '更新方式').filter({ hasText: method }).waitFor();
      await page.waitForFunction(() => {
        const button = document.querySelector('.zf-mode [aria-pressed=true]');
        const box = button?.getBoundingClientRect();
        return box && button.contains(document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2));
      });
      await page.goBack();
      await selected(page, '安装模式').filter({ hasText: '全新安装' }).waitFor();
      await selected(page, '安装方式').filter({ hasText: method }).waitFor();
    }
    console.log('向导通过', width);
  } catch (e) {
    errors.push([width, new URL(page.url()).pathname, e.message.slice(0, 350)]);
  }
  await page.close();
}

async function checkAssistant() {
  const page = await context.newPage();
  page.setDefaultTimeout(7000);
  // 用内存记录复制内容，避免改动运行测试的设备剪贴板。
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: async text => { window.testCopy = text; } },
    });
  });
  const button = name => page.getByRole('button', { name, exact: true });
  const field = name => page.getByLabel(name, { exact: true });
  const preview = page.locator('dialog[open] textarea');
  const checkTask = async (label, expected, secret) => {
    await button(label).click();
    const value = await preview.inputValue();
    for (const item of expected) assert(value.includes(item), label + ' 缺少 ' + item);
    if (secret) assert(!value.includes(secret), '提示词包含密码');
    await preview.fill(value + '\n补充说明');
    await button('复制内容').click();
    await page.waitForFunction(() => window.testCopy?.endsWith('补充说明'));
    assert.equal(await page.evaluate(() => window.testCopy), value + '\n补充说明');
    await page.keyboard.press('Escape');
    await preview.waitFor({ state: 'hidden' });
  };
  try {
    for (const [route, markdown] of [['/', '/index.md'], ['/example/', '/example/index.md'], ['/advanced/mcp', '/advanced/mcp.md']]) {
      await page.goto(origin + route + '?private=not-for-ai');
      await button('AI 辅助').click();
      await button('复制 Markdown 链接').click();
      await page.waitForFunction(url => window.testCopy === url, origin + markdown);
      await button('AI 辅助').click();
      await button('复制本文 Markdown').click();
      await page.waitForFunction(() => window.testCopy?.startsWith('# '));
      assert.equal(await page.evaluate(() => window.testCopy), await (await context.request.get(origin + markdown)).text());
    }
    await button('AI 辅助').click();
    await checkTask('生成本文 AI 提示词', ['system_overview', origin + '/advanced/mcp.md'], 'not-for-ai');
    await page.goto(origin + '/install/guide?platform=docker&method=compose');
    await field('宿主机端口').fill('7896');
    await page.getByRole('radio', { name: 'MySQL 8.4' }).check();
    const secret = 'Temporary-Secret-874';
    await page.locator('#zf-db-password').fill(secret);
    await checkTask('交给 AI 安装', ['7896:8080', 'ZFILE_DB_PASSWORD', 'mysql:8.4', 'method=compose'], secret);
    await button('更新版本').click();
    await field('容器名').fill('cloud-docs');
    await page.getByRole('radio', { name: '每天自动更新' }).check();
    await field('更新小时').fill('17');
    await checkTask('交给 AI 升级', ['cloud-docs', '0 17 * * *', 'mode=update']);
    await page.setViewportSize({ width: 320, height: 720 });
    await page.emulateMedia({ colorScheme: 'dark' });
    await page.goto(origin + '/config/docker-folders#run');
    await field('原容器名').fill('my-demo');
    await field('宿主机目录 1').fill('/media/docs');
    await field('ZFile 容器内路径 1').fill('/share/files');
    await checkTask('交给 AI 修改', ['my-demo', '/media/docs', '/share/files', '保留']);
    await page.goto(origin + '/question/start-fail');
    await field('容器名').fill('my-demo');
    await field('本机端口').fill('7896');
    await page.getByRole('combobox', { name: '遇到的问题' }).selectOption({ label: '502 错误' });
    await checkTask('让 AI 帮我排查', ['my-demo', '7896', '502 错误', '无法直接访问']);
    await page.getByRole('tab', { name: '飞牛应用' }).click();
    await field('存储空间编号').fill('4');
    await button('AI 可访问服务器').click();
    await checkTask('让 AI 帮我排查', ['8899', '/vol4/', '只读检查']);
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await page.evaluate(() => { navigator.clipboard.writeText = async () => { throw Error('blocked'); }; });
    await button('AI 辅助').click();
    await button('复制 Markdown 链接').click();
    assert.equal(await preview.inputValue(), origin + '/question/start-fail.md');
    console.log('AI 菜单、提示词与复制回退通过');
  } catch (e) {
    errors.push(['AI', page.url(), e.message.slice(0, 450)]);
  } finally {
    await page.close();
  }
}

try {
  await checkAssistant();
  if (!process.argv.includes('--ai-only')) {
    if (!process.argv.includes('--wizard-only')) await verifyHistory();
    for (const width of [1440, 390, 320]) await checkWizard(width);
  }
} finally {
  await browser.close();
}
if (errors.length) {
  console.error(errors.slice(0, 20));
  process.exitCode = 1;
}
