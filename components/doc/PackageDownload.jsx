import React from 'react';

const PACKAGES = {
  fnos: [
    {
      arch: 'Intel / AMD',
      badge: 'x86_64',
      file: 'zfile-pro-<版本号>-fnos-x86.fpk',
      desc: '常见 PC、迷你主机与 Intel / AMD 处理器设备',
    },
    {
      arch: '64 位 ARM',
      badge: 'arm64',
      file: 'zfile-pro-<版本号>-fnos-arm.fpk',
      desc: 'ARM64 架构设备',
    },
  ],
  synology: [
    {
      arch: 'Intel / AMD',
      badge: 'x86_64',
      file: 'zfile-pro-<版本号>-dsm7-x86_64.spk',
      desc: 'DS920+、DS923+、DS1621+ 等主流 x86 机型',
    },
    {
      arch: '64 位 ARM',
      badge: 'armv8',
      file: 'zfile-pro-<版本号>-dsm7-armv8.spk',
      desc: 'DS223、DS423、DS124 等 ARMv8 机型',
    },
  ],
};

const STABLE_URL = 'https://c.jun6.net/ZFILE-PRO/stable/';

export default function PackageDownload({ platform }) {
  const items = PACKAGES[platform] || [];
  if (import.meta.env.SSG_MD) return <>
    <p>在<a href={STABLE_URL}>稳定版目录</a>按机型下载对应的安装包。</p>
    <ul>{items.map(item => <li key={item.badge}>{item.arch}（{item.badge}） <code>{item.file}</code></li>)}</ul>
  </>;
  return (
    <div className="zf-pkg-grid" role="list" aria-label="按处理器架构下载安装包">
      {items.map((item) => (
        <div className="zf-pkg-card" role="listitem" key={item.badge}>
          <div className="zf-pkg-head">
            <strong>{item.arch}</strong>
            <span className="zf-pkg-badge">{item.badge}</span>
          </div>
          <p className="zf-pkg-desc">{item.desc}</p>
          <code className="zf-pkg-filename">{item.file}</code>
          <a className="zf-pkg-btn" href={STABLE_URL} target="_blank" rel="noreferrer">
            前往稳定版目录下载
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M7 17 17 7M8 7h9v9" />
            </svg>
          </a>
        </div>
      ))}
    </div>
  );
}
