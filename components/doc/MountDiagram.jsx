import React, { useState } from 'react';

function Icon({ name }) {
  const paths = {
    server: 'M3 4h18v6H3zM3 14h18v6H3zM7 7h1m-1 10h1',
    box: 'm12 2 9 5v10l-9 5-9-5V7zM3 7l9 5 9-5m-9 5v10',
    folder: 'M3 6a2 2 0 0 1 2-2h5l3 3h6a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2zM3 10h18',
    photo: 'M3 4h18v16H3zM3 16l5-5 6 6 3-3 4 4M16 9h.1',
    lock: 'M5 10h14v11H5zM8 10V7a4 4 0 1 1 8 0v3m-4 5v2',
    add: 'M12 5v14M5 12h14',
    remove: 'M5 12h14',
    link: 'M10 7H7a5 5 0 0 0 0 10h3m4 0h3a5 5 0 0 0 0-10h-3M7 12h10',
  };
  return <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor"
    strokeWidth="1.8" strokeLinejoin="round" strokeLinecap="round" aria-hidden="true">
    <path d={paths[name]} />
  </svg>;
}

function FileSystem({ container, path, visible }) {
  // 示例目录和用户选择的挂载点分开，避免同一棵树中重复出现。
  const siblings = (container ? ['/app', '/tmp', '/usr'] : ['/home', '/var', '/opt'])
    .filter(dir => path !== dir && !path.startsWith(dir + '/')).slice(0, 2);
  return <div className={'zf-fs ' + (container ? 'zf-fs-container' : 'zf-fs-host')}>
    <div>
      <div className="zf-fs-title">
        <Icon name={container ? 'box' : 'server'} />
        <strong>{container ? 'ZFile 容器' : '宿主机'}</strong>
      </div>
      <div className="zf-fs-tree">
        <div className="zf-fs-root"><Icon name="folder" /> / <span>根目录</span></div>
        {siblings.map(dir => <div className="zf-fs-branch" key={dir}><Icon name="folder" />{dir}</div>)}
      </div>
    </div>
    {visible ? <div className="zf-fs-mount">
      <div className="zf-fs-path"><Icon name="folder" /><b>{path}</b></div>
      <div className="zf-fs-file"><Icon name="photo" />海边.jpg</div>
    </div> : <div className="zf-fs-missing">看不到宿主机的照片</div>}
  </div>;
}

export default function MountDiagram({ mounts }) {
  const [mapped, setMapped] = useState(false);
  const first = mounts[0];
  return <section className="zf-diagram" aria-label="Docker 目录映射原理图解">
    <strong className="zf-map-heading">为什么需要配置才能访问</strong>
    <p>宿主机和容器各有独立的目录树，都从 <code>/</code> 开始。即使路径相同，未映射时容器也看不到宿主机里的文件。</p>
    {first ? <>
      <div className="zf-map-scene" data-mapped={mapped}>
        <FileSystem path={first.host} visible />
        <div className="zf-fs-bridge">
          <div className="zf-map-controls" role="group" aria-label="目录映射演示">
            <div className="zf-map-status">
              <strong>{mounts.length > 1 ? '第一组目录映射' : '目录映射'}</strong>
              <span>{mapped ? '已配置' : '未配置'}</span>
            </div>
            {mapped && <code dir="ltr"><b>{first.host}</b>:<wbr /><b>{first.target}</b></code>}
            <button type="button" onClick={() => setMapped(!mapped)}>
              <Icon name={mapped ? 'remove' : 'add'} />
              {mapped ? '移除映射' : '添加映射'}
            </button>
          </div>
          <div className="zf-map-line" aria-hidden="true">
            <Icon name={mapped ? 'link' : 'lock'} />
          </div>
        </div>
        <FileSystem path={first.target} container visible={mapped} />
      </div>
      <div className="zf-map-result" aria-live="polite">
        {mapped
          ? <div className="zf-map-explanation">
              <div><strong>冒号左侧</strong>是宿主机目录 <code>{first.host}</code>，这里存放着原文件。</div>
              <div><strong>冒号右侧</strong>是容器内路径 <code>{first.target}</code>。在 ZFile 添加本地存储时，把它填入「文件路径」。</div>
            </div>
          : <div>点击「添加映射」，看看容器里会多出什么。实际部署时，请按下方步骤配置并重建容器。</div>}
      </div>
    </> : <div className="zf-map-empty">请在下方补全目录，即可预览映射。</div>}
  </section>;
}
