import { locations, pathMethods } from '../components/configPaths.js';
import { METHODS, PLATFORMS } from '../components/install-wizard/installConfig.js';

// MDX 能提取 NAS 教程正文，动态渲染的向导选项则需要单独加入搜索目录。
export function indexGuides(pages) {
  for (const page of pages) {
    // 用等长空白保留各章节在搜索正文中的字符位置。
    page.content = page.content.replace(/^<(?:ConfigPathGuide|ConfigPathTable|PackageDownload|DeployCommand|NginxConfigBuilder|DockerFolderGuide)\b[^\n]*\/>$/gm, line => ' '.repeat(line.length));
    if (page.routePath === '/config/docker-folders') page.content = page.description || page.frontmatter.description;
    if (page.routePath === '/config/config-path') {
      for (const { id, label } of PLATFORMS) {
        page.toc.push({ id, text: label + ' · 配置文件与运行目录', depth: 2, charIndex: page.content.length });
        const paths = pathMethods[id].flatMap(method => [method.label, ...Object.values(locations[method.location])]);
        page.content += '\n' + label + ' ' + [...new Set(paths)].join(' ');
        if (id === 'docker') page.content += ' 挂载配置文件 环境变量 /root/application.properties /tmp/tus';
        if (['linux', 'windows', 'script'].includes(id)) page.content += ' 注册系统服务 zfile.db.path zfile.log.path service restart';
      }
    }
    if (page.routePath !== '/install/guide') continue;
    page.content = page.content.replace(/^(?:<InstallWizard nasGuides=\{\{|synology: \{ install:|, update:)$/gm, line => ' '.repeat(line.length));
    // 两份 NAS 教程共享一个路由，分别给开头的说明和重名的子标题标出平台。
    for (const [id, pattern, text] of [['synology', /^DSM /m, '群晖'], ['fnos', /^适用于 fnOS/m, '飞牛']]) {
      const charIndex = page.content.search(pattern);
      if (charIndex >= 0) page.toc.push({ id: 'platform=' + id, text, depth: 2, charIndex });
    }
    page.toc.sort((a, b) => a.charIndex - b.charIndex);
    const add = (id, text) => {
      // 选项只有标题，没有对应的静态正文段落。
      page.toc.push({ id, text, depth: 2, charIndex: page.content.length });
    };
    add('mode=install', '全新安装');
    add('mode=update', '更新版本');
    for (const { id, label, desc } of PLATFORMS) {
      const choices = METHODS[id];
      if (!choices) add('platform=' + id, label + ' · ' + desc);
      for (const method of choices || []) {
        const name = id === 'docker' ? method.label : label + ' · ' + method.label;
        add('platform=' + id + '&method=' + method.id, name);
      }
    }
  }
}
