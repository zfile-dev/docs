import React, { useRef, useState } from 'react';
import { REGISTRIES } from './installConfig';
import { nextFolder, pathsForRoot } from './commandGenerator';

const paths = {
  folder: 'M3 7V5a2 2 0 0 1 2-2h5l3 3h6a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7Zm0 2h18',
  copy: 'M9 9h11v12H9zM15 6V3H4v12h2',
  check: 'm5 12 4 4 10-10',
  plus: 'M12 5v14M5 12h14',
  reset: 'M3 5v5h5M4 9a8.5 8.5 0 1 1 .2 7',
  arrow: 'M4 12h16m-6-6 6 6-6 6',
  remove: 'M3 6h18M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7',
  down: 'm6 9 6 6 6-6',
  eye: 'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12m13 0a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
  hide: 'm3 3 18 18M9 5q7-2 13 7l-3 4M6 7l-4 5q5 9 14 6m-6-8a3 3 0 0 0 4 4',
};

function Icon({ name, size = 17 }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor"
    strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={paths[name]} /></svg>;
}

function Options({ label, items, value, change, name }) {
  return <div role="radiogroup" aria-label={label} className="zf-segments">
    {items.map(item => <label key={String(item.id)}>
      <input type="radio" name={name} checked={item.id === value} onChange={() => change(item.id)} />
      <span>{item.label}</span>
    </label>)}
  </div>;
}

function Target({ path, label, onChange }) {
  const [status, setStatus] = useState('');
  const timer = useRef();
  async function copy() {
    try {
      await navigator.clipboard.writeText(path);
      setStatus('已复制');
    } catch {
      setStatus('请手动复制');
    }
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setStatus(''), 1800);
  }
  return <div className="zf-destination">
    <input aria-label={label} type="text" autoComplete="off" value={path} placeholder="自动填入" spellCheck={false} onChange={e => onChange(e.target.value)} />
    <button type="button" className="zf-tool" disabled={!path} aria-label={'复制 ' + path} title="复制 ZFile 容器内路径" onClick={copy}>
      <Icon name={status === '已复制' ? 'check' : 'copy'} size={16} />
    </button>
    {status && <span className="zf-feedback" role="status">{status}</span>}
  </div>;
}

const databases = [
  { id: 'sqlite', label: 'SQLite' },
  { id: 'mysql', label: 'MySQL 8.4' },
  { id: 'postgres', label: 'PostgreSQL 16' },
];

function MappingHelp({ source, target }) {
  if (!source || !target || source === target) return null;
  return <div className="zf-mapping-warning" role="note">
    <strong>两边路径不同</strong>
    <p>在 ZFile 中添加本地存储时，请填写容器内的路径。</p>
    <div className="zf-mapping-diagram" aria-label="Docker 目录映射关系">
      <span><b>宿主机</b><code>{source}</code></span>
      <span className="zf-mapping-arrow" aria-hidden="true">映射到 →</span>
      <span><b>容器内 / ZFile</b><code>{target}</code></span>
    </div>
  </div>;
}

function Folders({ folders, update }) {
  const [removed, setRemoved] = useState(null);
  const inputs = useRef(new Map());
  const enabled = folders.length > 0;
  function toggle(needed) {
    setRemoved(null);
    update(needed ? [nextFolder([])] : []);
  }
  function patch(slot, patch) {
    update(folders.map(f => f.slot === slot ? { ...f, ...patch } : f));
  }
  function sourceChange(row, source) {
    const currentTarget = row.target ?? row.source;
    patch(row.slot, {
      source,
      ...(currentTarget === row.source || !currentTarget ? { target: source } : {}),
    });
  }
  function add() {
    const next = nextFolder(folders);
    setRemoved(null);
    update([...folders, next]);
    requestAnimationFrame(() => inputs.current.get(next.slot)?.focus());
  }
  function remove(row, index) {
    setRemoved({ row, index });
    update(folders.filter(f => f.slot !== row.slot));
  }
  function undo() {
    const restored = [...folders];
    restored.splice(removed.index, 0, removed.row);
    update(restored);
    setRemoved(null);
  }
  return <section className="zf-folders" aria-label="本地存储">
    <div className="zf-form-heading">
      <h3>需要让 ZFile 访问这台服务器上的文件吗？</h3>
      <Options label="访问本地文件" name="local-files" value={enabled} change={toggle}
        items={[{ id: false, label: '不需要' }, { id: true, label: '需要' }]} />
    </div>
    {enabled ? <>
      <p>填写希望 ZFile 访问的目录。</p>
      <div className="zf-volume zf-volume-labels" aria-hidden="true">
        <span>宿主机目录</span><span /><span>ZFile 容器内路径</span>
      </div>
      {folders.map((row, index) => {
        const path = row.target ?? row.source;
        return <React.Fragment key={row.slot}>
          <div className="zf-volume zf-volume-fields" role="group" aria-label={'目录 ' + (index + 1)}>
            <label className="zf-source">
              <span className="zf-compact-label">宿主机目录</span>
              <span className="zf-folder-input"><Icon name="folder" />
                <input aria-label={'宿主机目录 ' + (index + 1)} type="text" autoComplete="off" value={row.source} spellCheck={false}
                  ref={el => { if (el) inputs.current.set(row.slot, el); else inputs.current.delete(row.slot); }}
                  onChange={e => sourceChange(row, e.target.value)}
                  placeholder={index === 0 ? '例如 /srv/photos' : '例如 /mnt/media'} />
              </span>
            </label>
            <span className="zf-volume-arrow"><Icon name="arrow" size={18} /></span>
            <div className="zf-target">
              <span className="zf-compact-label">ZFile 容器内路径</span>
              <Target path={path} label={'ZFile 容器内路径 ' + (index + 1)} onChange={target => patch(row.slot, { target })} />
            </div>
            <button type="button" className="zf-tool zf-remove" title="移除映射，不删除文件" aria-label={'移除目录 ' + (index + 1)}
              onClick={() => remove(row, index)}>
              <Icon name="remove" />
            </button>
          </div>
          <MappingHelp source={row.source} target={path} />
        </React.Fragment>;
      })}
    </> : <p>只用网盘或对象存储时，选「不需要」即可。要共享本机的照片、视频等文件，请选「需要」。</p>}
    {(enabled || removed) && <div className="zf-volume-help">
      {enabled && <button type="button" className="zf-action" onClick={add}><Icon name="plus" />添加目录</button>}
      {removed && <span role="status">已移除映射，原文件保留。<button type="button" className="zf-action" onClick={undo}>撤销</button></span>}
    </div>}
  </section>;
}

export default function DockerSettings({ form, method, change, reset, regenerate, error }) {
  const [reveal, setReveal] = useState(false);
  const text = (key, label) => <label className="zf-config-field">
    <span>{label}</span>
    <input type="text" value={form[key]} autoComplete="off" spellCheck={false} onChange={e => change(key, e.target.value)} />
  </label>;
  const validPort = /^[1-9]\d{0,4}$/.test(form.port) && Number(form.port) <= 65535;
  function changeRoot(rootDir) {
    const next = pathsForRoot(rootDir);
    const oldPaths = pathsForRoot(form.rootDir);
    change('rootDir', rootDir);
    ['dbDir', 'logDir', 'cacheDir', 'uploadDir', 'configFile', 'mysqlDir'].forEach(key => {
      const oldDatabaseDir = oldPaths.rootDir + '/postgres';
      if (form[key] === oldPaths[key] || (key === 'mysqlDir' && form[key] === oldDatabaseDir)) {
        change(key, key === 'mysqlDir' && form.database === 'postgres' ? next.rootDir + '/postgres' : next[key]);
      }
    });
  }
  return <section className="zf-deploy" aria-label="部署设置">
    <div className="zf-form-heading zf-form-top">
      <h2 id="docker-config" className="rp-toc-include">部署设置</h2>
      <button className="zf-action zf-reset" type="button" onClick={() => { reset(); setReveal(false); }}><Icon name="reset" size={15} />恢复默认</button>
    </div>
    <div className="zf-basic">
      <div className="zf-setting">
        <label htmlFor="zf-root-dir">部署目录</label>
        <div className="zf-root-field">
          <input id="zf-root-dir" type="text" value={form.rootDir} autoComplete="off" spellCheck={false}
            onChange={e => changeRoot(e.target.value)} />
          <span>数据库、日志、缓存和配置文件默认放在这里，不包含本地存储中的用户文件。</span>
        </div>
      </div>
      <div className="zf-setting">
        <span>镜像来源</span>
        <Options name="registry" label="镜像来源" items={REGISTRIES} value={form.registry} change={v => change('registry', v)} />
      </div>
      <div className="zf-setting">
        <label htmlFor="zf-external-port">宿主机端口</label>
        <div className="zf-port">
          <input id="zf-external-port" inputMode="numeric" type="text" value={form.port} aria-invalid={!validPort}
            onChange={e => change('port', e.target.value)} autoComplete="off" />
          {validPort ? <span>访问地址 <bdi>http://服务器地址:{form.port}</bdi></span> : <span className="zf-invalid">端口范围为 1 到 65535</span>}
        </div>
      </div>
    </div>
    <Folders key={form.resetKey} folders={form.folders} update={value => change('folders', value)} />
    {method === 'compose' && <section className="zf-db" aria-label="数据库设置">
      <div className="zf-setting">
        <span>数据库</span>
        <div className="zf-db-options">
          <Options label="数据库" name="database" items={databases} value={form.database}
            change={v => {
              setReveal(false);
              const defaultMysqlDir = form.rootDir + '/mysql';
              const defaultPostgresDir = form.rootDir + '/postgres';
              change('database', v);
              if (form.mysqlDir === defaultMysqlDir && v === 'postgres') change('mysqlDir', defaultPostgresDir);
              if (form.mysqlDir === defaultPostgresDir && v === 'mysql') change('mysqlDir', defaultMysqlDir);
            }} />
          <span>{form.database === 'sqlite' ? '内置，无需额外配置' : '同时创建数据库容器'}</span>
        </div>
      </div>
      {form.database !== 'sqlite' && <div className="zf-db-details">
        {text('mysqlDir', form.database === 'postgres' ? 'PostgreSQL 目录' : 'MySQL 目录')}
        <div className="zf-config-field">
          <label htmlFor="zf-db-password">数据库密码</label>
          <div className="zf-password">
            <input type={reveal ? 'text' : 'password'} id="zf-db-password" value={form.password} autoComplete="new-password"
              onChange={e => change('password', e.target.value)} spellCheck={false} />
            <button type="button" className="zf-tool" aria-label={reveal ? '隐藏密码' : '显示密码'} onClick={() => setReveal(v => !v)}>
              <Icon name={reveal ? 'hide' : 'eye'} />
            </button>
            <button type="button" className="zf-action" onClick={regenerate}>重新生成</button>
          </div>
        </div>
        <p>密码会写入下方编排文件。请保存首次部署的文件，刷新后会生成新密码。<a href="/config/config-db#docker-env">连接已有数据库</a></p>
      </div>}
    </section>}
    <details className="zf-advanced" open={form.expanded} onToggle={e => {
      if (form.expanded !== e.currentTarget.open) change('expanded', e.currentTarget.open);
    }}>
      <summary>高级设置 <span>数据库、日志、缓存和配置文件</span><Icon name="down" /></summary>
      <div className="zf-advanced-fields">
        {text('dbDir', '数据库目录')}
        {text('logDir', '日志目录')}
        {text('cacheDir', '缓存目录')}
        {text('uploadDir', '上传临时目录')}
        <label className="zf-config-toggle"><input type="checkbox" checked={form.withConfig}
          onChange={e => change('withConfig', e.target.checked)} />使用宿主机上的配置文件</label>
        {form.withConfig && text('configFile', '配置文件')}
      </div>
    </details>
    {error && (form.folders.length === 1 && !form.folders[0].source && validPort
      ? <div role="status" className="zf-form-hint">填写宿主机目录后，下方会生成部署命令。</div>
      : <div role="alert" className="zf-form-error">{error}</div>)}
  </section>;
}
