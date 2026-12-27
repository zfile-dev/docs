import React, { useState } from 'react';
import './guide-diagrams.css';

const paths = {
  disk: 'M5 4h14l3 10v5a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1v-5L5 4ZM2 14h20M6 17h1m3 0h1',
  folder: 'M2 7V5a1 1 0 0 1 1-1h6l3 3h9a1 1 0 0 1 1 1v10a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V7Zm0 3h20',
  home: 'm2 11 10-9 10 9M5 9v12h5v-7h4v7h5V9',
  browser: 'M2 4h20v16H2zM2 9h20M5 6.5h.1m3 0h.1',
  server: 'M3 4h18v6H3zM3 14h18v6H3zM6 7h1m-1 10h1',
  cloud: 'M6 19a5 5 0 0 1-1-9.9A7 7 0 0 1 18.7 9 5 5 0 0 1 18 19Z',
  arrow: 'M3 12h18m-6-6 6 6-6 6',
};

function Icon({ name }) {
  return <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none"
    stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
    <path d={paths[name]} />
  </svg>;
}

const drives = [
  { name: '硬盘 A', path: '/data/movies', folder: '电影' },
  { name: '硬盘 B', path: '/data/series', folder: '剧集' },
];

export function StorageTree() {
  const [mounted, setMounted] = useState(true);
  if (import.meta.env.SSG_MD) return <p>挂载路径留空时，首页直接显示硬盘 A 和硬盘 B。
    设置后，首页的「影视 → 电影」指向硬盘 A 的 /data/movies，「影视 → 剧集」指向硬盘 B 的 /data/series。</p>;

  const entries = drives.map(({ name, folder }, i) =>
    <div key={name} className="zf-branch">
      <div className="zf-entry" data-drive={i}>
        <Icon name={mounted ? 'folder' : 'disk'} />
        <b>{mounted ? folder : name}</b>
        {mounted && <small>{name}</small>}
      </div>
    </div>);

  return <section className="zf-illustration" aria-label="存储源挂载路径示意图">
    <div className="zf-switch" role="group" aria-label="切换挂载示例">
      {['路径留空', '挂载到影视'].map((label, i) =>
        <button key={label} type="button" aria-pressed={mounted === Boolean(i)}
          onClick={() => setMounted(Boolean(i))}>{label}</button>)}
    </div>
    <div className="zf-storage-pair" aria-live="polite">
      <div>
        <strong>后台配置</strong>
        {drives.map(({ name, folder, path }, i) =>
          <div key={name} className="zf-source" data-drive={i}>
            <div><Icon name="disk" /><b>{name}</b><small>{path}</small></div>
            <div>挂载路径 <b>{mounted ? '/影视/' + folder : '留空'}</b></div>
          </div>)}
      </div>
      <Icon name="arrow" />
      <div>
        <strong>文件首页</strong>
        <div className="zf-tree">
          <div><Icon name="home" />首页</div>
          {mounted ? <div className="zf-branch">
            <div><Icon name="folder" />影视</div>{entries}
          </div> : entries}
        </div>
      </div>
    </div>
  </section>;
}

function Step({ icon, name }) {
  return <span className="zf-node"><Icon name={icon} />{name}</span>;
}

function Route({ from, to, via }) {
  return <div className="zf-route">
    <Step {...from} />
    <span className="zf-direction"><i /></span>
    {via && <><Step {...via} /><span className="zf-direction"><i /></span></>}
    <Step {...to} />
  </div>;
}

const browser = { name: '浏览器', icon: 'browser' };
const zfile = { name: 'ZFile', icon: 'server' };
const cloud = { name: 'CloudDrive2', icon: 'cloud' };

export function DownloadRoutes() {
  if (import.meta.env.SSG_MD) return <p>默认中转时，文件从 CloudDrive2 经 ZFile 传到浏览器。直连时，文件从 CloudDrive2 直接传到浏览器。</p>;
  return <section className="zf-illustration" aria-label="文件下载流向">
    <strong>默认中转</strong>
    <Route from={cloud} via={zfile} to={browser} />
    <strong>直连下载</strong>
    <Route from={cloud} to={browser} />
  </section>;
}
