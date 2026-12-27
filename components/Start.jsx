import React from 'react';
import { PLATFORMS } from './install-wizard/installConfig';
import { PLATFORM_ICONS } from './install-wizard/PlatformIcons';

const groups = [
  ['连接存储', 'storage', [
    ['添加本地存储', '/example/local'],
    ['网盘、对象存储与文件协议', '/example/'],
    ['比较各存储源的功能', '/storage-type'],
  ]],
  ['配置站点', 'files', [
    ['绑定域名与 HTTPS', '/question/nginx-proxy-config'],
    ['用 WebDAV 访问文件', '/advanced/webdav'],
    ['配置 Office 预览与编辑', '/advanced/only-office'],
  ]],
  ['维护与排障', 'security', [
    ['使用 AI 管理 ZFile（MCP）', '/advanced/mcp'],
    ['备份与迁移数据', '/question/backup'],
    ['找回管理员账号', '/question/reset-password'],
    ['启动失败或无法访问', '/question/start-fail'],
  ]],
];

const Arrow = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M4 12h15m-6-6 6 6-6 6"/>
  </svg>
);

export default function Start() {
  if (import.meta.env.SSG_MD) return <>
    <p>先按运行环境安装 ZFile，再在后台添加存储源。</p>
    <h2>选择安装环境</h2>
    <ul>{PLATFORMS.map(({ id, label, desc }) =>
      <li key={id}><a href={'/install/guide?platform=' + id}>{label}</a>（{desc}）</li>)}</ul>
    <p><a href="/install/guide?mode=update">更新已有实例</a></p>
    {groups.map(([title, id, links]) => <React.Fragment key={id}>
      <h2>{title}</h2>
      <ul>{links.map(([text, url]) => <li key={url}><a href={url}>{text}</a></li>)}</ul>
    </React.Fragment>)}
  </>;
  return (
    <div className="zf-start">
      <nav className="zf-jump" aria-label="快速导航">
        {groups.map(([name, id]) => <a key={id} href={'#' + id}>{name}</a>)}
      </nav>
      <section id="deploy">
        <div className="zf-start-heading">
          <h2>选择安装环境</h2>
          <a href="/install/guide?mode=update">更新已有实例 <Arrow /></a>
        </div>
        <div className="zf-start-grid">
          {PLATFORMS.map(({ id, label, desc }) => (
            <a key={id} href={`/install/guide?platform=${id}`}>
              <span aria-hidden="true" className={`zf-icon zf-icon--${id}`}>{PLATFORM_ICONS[id]}</span>
              <strong>{label}</strong>
              <small>{desc}</small>
            </a>
          ))}
        </div>
      </section>
      <div className="zf-topics">
        {groups.map(([title, id, links]) => (
          <section key={id} id={id}>
            <h2>{title}</h2>
            {links.map(([name, href]) => <a key={href} href={href}>{name}<Arrow /></a>)}
          </section>
        ))}
      </div>
    </div>
  );
}
