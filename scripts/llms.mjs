// Rspress 默认按顶栏分组。本站顶栏全是外链，改用侧栏顺序，并收录还没加入侧栏的页面。
export function renderLlms({ title, siteOrigin, sections }, navigation) {
  const pages = new Map(sections.flatMap(section => section.pages.map(page => [page.routePath, page])));
  const lines = [
    '# ' + title, '',
    '> ZFile 在线网盘的安装、升级、存储源接入、配置、MCP 接入与故障排查指南。',
    '', '交互式向导按部署环境生成命令。操作前请核对安装方式、版本和数据目录。',
    '', '## 快速开始', '',
    `- [快速开始](${siteOrigin}/index.md)`,
  ];
  function append(path) {
    const page = pages.get(path);
    if (!page) return;
    pages.delete(path);
    const summary = page.description?.replace(/\s+/g, ' ').trim().match(/^.*?[。！？]|^.+$/u)?.[0];
    lines.push(`- [${page.title}](${page.link})${summary ? ': ' + summary : ''}`);
  }
  for (const item of navigation) {
    if (item.link === '/storage-type') lines.push('', '## 存储源', '');
    if (item.link === '/changelog') lines.push('', '## 更多资料', '');
    if (item.items) lines.push('', '## ' + item.text, '');
    append(item.link);
    for (const child of item.items || []) append(child.link);
  }
  for (const path of pages.keys()) append(path);
  lines.push(`- [全部文档](${siteOrigin}/llms-full.txt)`, '');
  return lines.join('\n');
}
