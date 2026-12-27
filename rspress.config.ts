import path from 'node:path';
import { defineConfig } from '@rspress/core';
import { pluginSitemap } from '@rspress/plugin-sitemap';
import { renderLlms } from './scripts/llms.mjs';
import { exampleIcons } from './scripts/example-icons.mjs';
import { sidebar } from './sidebar';
import { indexGuides } from './scripts/guide-search.mjs';

export default defineConfig({
  root: path.join(__dirname, 'docs'),
  outDir: 'build',
  lang: 'zh',
  siteOrigin: new URL(process.env.DOCS_ORIGIN || 'https://docs.zfile.vip').origin,
  llms: { llmsTxt: context => renderLlms(context, sidebar['/']) },
  markdown: { rehypePlugins: [exampleIcons] },
  route: { cleanUrls: true },
  title: 'ZFile 文档',
  description: 'ZFile 在线网盘文档',
  icon: '/img/favicon.ico',
  logo: '/img/zfile-basic.svg',
  logoText: 'ZFile 文档',
  globalStyles: path.join(__dirname, 'styles/index.css'),
  // 旧地址跳转脚本（含百度统计），nginx 对其禁用缓存
  // 注意：数组写法 ['script', {...}] 不会输出闭合标签，必须写完整 HTML
  head: ['<script type="module" src="/script/script.js"></script>'],
  mediumZoom: { selector: '.rspress-doc img:not(.zf-shot img, .zf-storage-icon)' },
  plugins: [
    { name: 'zfile-guide-search', modifySearchIndexData: indexGuides },
    pluginSitemap({ siteUrl: 'https://docs.zfile.vip' }),
  ],
  builderConfig: {
    // Rspress 2.0.23 可能复用旧的虚拟模块，导致搜索脚本请求上一次构建的索引。
    performance: { buildCache: false },
    resolve: {
      alias: { '@site/component': path.join(__dirname, 'components') },
    },
  },
  themeConfig: {
    llmsUI: false,
    nav: [
      { text: '版本对比', link: '/editions' },
      { text: '更新日志', link: '/changelog' },
      { text: '服务器推荐', link: '/ad/' },
      { text: '官网', link: 'https://zfile.vip' },
      { text: '演示站', link: 'https://demo.zfile.vip' },
      {
        text: 'QQ 交流群',
        items: [
          { text: 'QQ 交流群（1 群已满）', link: 'https://jq.qq.com/?_wv=1027&k=7f4iEaje' },
          { text: 'QQ 交流群（2 群）', link: 'https://qm.qq.com/cgi-bin/qm/qr?k=JJcfuIVYiPJ5GDa5_gm8UFLrgWwC9ptD&jump_from=webapi&authKey=dSdYtP2MZxQuTF+Z0+XhWuARuVFUhmoRWWUYRa8/JHLZ8H8bqPzLdabkOc7l5eO8' },
          { text: '捐赠版交流群（授权后台查看）', link: 'https://www.zfile.vip/login' },
        ],
      },
    ],
    socialLinks: [{ icon: 'github', mode: 'link', content: 'https://github.com/zfile-dev/zfile' }],
    sidebar,
    outlineTitle: '本页目录',
    prevPageText: '上一页',
    nextPageText: '下一页',
    searchPlaceholderText: '搜索文档',
    searchNoResultsText: '没有找到相关结果',
    'overview.filterNameText': '筛选',
    'overview.filterPlaceholderText': '输入关键词',
    'overview.filterNoResultText': '没有匹配的存储源',
    footer: {
      message:
        'GitHub：<a href="https://github.com/zfile-dev/zfile" target="_blank">后端</a> · ' +
        '<a href="https://github.com/zfile-dev/zfile-vue" target="_blank">前端</a> · ' +
        '<a href="https://github.com/zfile-dev/docs" target="_blank">文档</a>' +
        `<br/>Copyright © ${new Date().getFullYear()} ZFile`,
    },
  },
});
