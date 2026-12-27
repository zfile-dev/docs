import InstallTask from '../ai/InstallTask';
import React, { useEffect, useState } from 'react';
import { useLocation, useNavigate, useSite } from '@rspress/core/runtime';
import { PLATFORMS, METHODS, selectionFromUrl } from './installConfig';
import { Choices, MethodContext } from './Choices';
import { PLATFORM_ICONS } from './PlatformIcons';
import DockerGuide from './DockerGuide';
import NativeGuide from './NativeGuide';
import DsmTutorial from './DsmTutorial';
import PanelGuide from './PanelGuide';

const modes = [
  { id: 'install', label: '全新安装', path: 'M12 3v12m-5-5 5 5 5-5M4 15v4a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-4' },
  { id: 'update', label: '更新版本', path: 'M20 10a8 8 0 0 0-14-3L4 10m0-6v6h6m-6 4a8 8 0 0 0 14 3l2-3m0 6v-6h-6' },
];

function readSelection() {
  return selectionFromUrl(new URL(location.href));
}

function GuideLinks({ nasGuides }) {
  const { site } = useSite();
  return <>
    <p>选择实际部署方式查看安装命令和图文步骤。升级前先备份数据库与配置文件。</p>
    {PLATFORMS.map(({ id, label, desc }) => {
      const url = site.siteOrigin + '/install/guide?platform=' + id;
      return <p key={id}><strong>{label}</strong>（{desc}）{' '}
        {(METHODS[id] || [{ label: '安装' }]).map(method =>
          <React.Fragment key={method.label}><a href={url + (method.id ? '&method=' + method.id : '')}>{method.label}</a>{' '}</React.Fragment>)}
        <a href={url + '&mode=update'}>更新</a>
      </p>;
    })}
    <p>以下各节是独立方案，只执行与实际环境相符的一种。路径和端口为示例，请先核对原有数据、挂载与权限。</p>
    {PLATFORMS.map(({ id, label }) => <React.Fragment key={id}>
      <h2>{label} · 全新安装</h2>
      {['script', 'windows', 'linux'].includes(id) && <NativeGuide platform={id} />}
      {id === 'docker' && <DockerGuide />}
      {nasGuides[id]?.install}
      {id === 'synology' && <DsmTutorial mode="install" />}
      {['onepanel', 'baota'].includes(id) && <PanelGuide platform={id} />}
      <h2>{label} · 更新版本</h2>
      {['script', 'windows', 'linux'].includes(id) && <NativeGuide platform={id} update />}
      {id === 'docker' && <DockerGuide update />}
      {nasGuides[id]?.update}
      {id === 'synology' && <DsmTutorial mode="update" />}
      {['onepanel', 'baota'].includes(id) && <PanelGuide platform={id} update />}
    </React.Fragment>)}
  </>;
}

export default function InstallWizard(props) {
  return import.meta.env.SSG_MD ? <GuideLinks {...props} /> : <InteractiveWizard {...props} />;
}

function InteractiveWizard({ nasGuides }) {
  const [selection, setSelection] = useState(null);

  const route = useLocation();
  const navigate = useNavigate();

  useEffect(() => {
    setSelection(readSelection());
  }, [route.search, route.hash, route.key]);

  useEffect(() => {
    if (!selection) return;
    const hash = location.hash.slice(1);
    if (/^[\w-]+$/.test(hash)) document.getElementById(hash)?.scrollIntoView();
    else if (window.scrollY) window.scrollTo({ top: 0, behavior: 'instant' });
  }, [selection]);

  const { platform, mode, method } = selection || { platform: PLATFORMS[0].id, mode: 'install' };
  const update = mode === 'update';
  function choose(changes) {
    const next = { ...(selection || readSelection()), ...changes };
    if (changes.platform && changes.platform !== platform) next.method = METHODS[next.platform]?.[0].id;
    const url = new URL(location.href);
    url.hash = '';
    url.searchParams.set('platform', next.platform);
    url.searchParams.delete('installMode');
    if (next.method) url.searchParams.set('method', next.method);
    else url.searchParams.delete('method');
    if (next.mode === 'update') url.searchParams.set('mode', next.mode);
    else url.searchParams.delete('mode');
    if (url.href !== location.href) navigate(url.pathname + url.search);
  }

  return (
    <div className="zf-wizard">
      <div className="zf-mode" id="install-mode" role="group" aria-label="安装模式">
        {modes.map((item) => (
          <button key={item.id} type="button" aria-pressed={mode === item.id}
            onClick={() => choose({ mode: item.id })}>
            <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor"
              strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d={item.path} />
            </svg>
            {item.label}
          </button>
        ))}
      </div>
      <div id="install-env">
        <div className="zf-env-heading">
          <h2>{update ? '原安装环境' : '安装环境'}</h2>
          {!update && <span>还没有服务器？<a href="/ad/">查看推荐和优惠</a></span>}
        </div>
        <Choices label="安装环境" items={PLATFORMS} value={platform} icons={PLATFORM_ICONS}
          onChange={(platform) => choose({ platform })} />
      </div>
      {selection && <>
        {METHODS[platform]?.length > 1 && !(platform === 'docker' && update) && (
          <section className="zf-method" id={platform + '-method'}>
            <h2>{update ? '更新方式' : '安装方式'}</h2>
            <Choices label={update ? '更新方式' : '安装方式'} items={METHODS[platform]} value={method}
              onChange={(method) => choose({ method })} />
          </section>
        )}
        <div className="zf-guide" key={[platform, method, mode].join('-')}>
          {platform === 'docker' && <DockerGuide method={method} update={update} />}
          {['linux', 'windows', 'script'].includes(platform) && <NativeGuide platform={platform} update={update} />}
          {['onepanel', 'baota'].includes(platform) && <PanelGuide platform={platform} update={update} />}
          {['fnos', 'synology'].includes(platform) && (
            <MethodContext.Provider value={method}>
              <InstallTask platform={platform} method={method} update={update} />
              {method === 'docker' ? <DsmTutorial mode={mode} /> : nasGuides[platform][mode]}
            </MethodContext.Provider>
          )}
        </div>
        {!update && <p className="zf-next"><a href="/example/">下一步 · 添加存储源 →</a> <a href="/question/start-fail">无法访问？</a></p>}
      </>}
    </div>
  );
}
