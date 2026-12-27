import InstallTask from '../ai/InstallTask';
import React, { useMemo, useState } from 'react';
import { CodeBlockRuntime } from '@rspress/core/theme';
import { validContainer } from '../ai/diagnostics';
import DockerSettings from './DockerSettings';
import { dockerSession } from './dockerSession';
import { compose, defaults, dockerRun, downloadConfig, validate } from './commandGenerator';
import { LIST_ZFILE_CONTAINERS } from '../configPaths';

function randomPassword() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789';
  const bytes = crypto.getRandomValues(new Uint8Array(24));
  return Array.from(bytes, n => chars[n % chars.length]).join('');
}

function Update({ automatic = false }) {
  const [container, setContainer] = useState('zfile-pro');
  const [updateMode, setUpdateMode] = useState(automatic ? 'auto' : 'manual');
  const [hour, setHour] = useState('2');
  const safeContainer = container.trim() || 'zfile-pro';
  function changeHour(raw) {
    const value = raw.trim();
    if (value === '') {
      setHour('');
      return;
    }
    const num = Number(value);
    if (Number.isNaN(num)) return;
    setHour(String(Math.min(23, Math.max(0, Math.trunc(num)))));
  }
  const safeHour = hour === '' ? '0' : hour;
  const oncePrefix = '  watchducker --once ';
  const once = `docker run --rm \\
  -v /var/run/docker.sock:/var/run/docker.sock \\
  naomi233/watchducker:latest \\
${oncePrefix}${safeContainer}`;
  const cronPrefix = `  watchducker --cron "0 ${safeHour} * * *" `;
  const scheduled = `docker run -d --name watchducker-zfile --restart unless-stopped \\
  -e TZ=Asia/Shanghai \\
  -v /var/run/docker.sock:/var/run/docker.sock \\
  naomi233/watchducker:latest \\
${cronPrefix}${safeContainer}`;
  const onceShiki = useMemo(() => ({
    decorations: [{
      start: { line: 3, character: oncePrefix.length },
      end: { line: 3, character: oncePrefix.length + safeContainer.length },
      properties: { class: 'zf-code-highlight' },
    }],
  }), [oncePrefix.length, safeContainer.length]);
  const scheduledShiki = useMemo(() => ({
    decorations: [{
      start: { line: 4, character: cronPrefix.length },
      end: { line: 4, character: cronPrefix.length + safeContainer.length },
      properties: { class: 'zf-code-highlight' },
    }],
  }), [cronPrefix.length, safeContainer.length]);
  return <>
    {!import.meta.env.SSG_MD && <section className="zf-update-card" aria-label="更新设置">
      <div className="zf-update-card__head">更新设置</div>
      <div className="zf-update-card__body">
        <div className="zf-setting">
          <label htmlFor="zf-update-container">容器名</label>
          <input
            id="zf-update-container"
            type="text"
            value={container}
            onChange={e => setContainer(e.target.value)}
            placeholder="zfile-pro"
            spellCheck={false}
          />
        </div>
        <details className="zf-inline-help">
          <summary>不确定容器名？查看查询命令</summary>
          <p>在服务器执行下面的命令，第一列就是容器名。</p>
          <CodeBlockRuntime lang="bash" code={LIST_ZFILE_CONTAINERS} />
        </details>
        <div className="zf-setting">
          <span>更新方式</span>
          <div role="radiogroup" aria-label="Docker 更新模式" className="zf-segments">
            <label>
              <input type="radio" name="docker-update-mode" checked={updateMode === 'manual'} onChange={() => setUpdateMode('manual')} />
              <span>手动更新</span>
            </label>
            <label>
              <input type="radio" name="docker-update-mode" checked={updateMode === 'auto'} onChange={() => setUpdateMode('auto')} />
              <span>每天自动更新</span>
            </label>
          </div>
        </div>
        {updateMode === 'auto' && (
          <div className="zf-setting">
            <label htmlFor="zf-update-hour">更新时间</label>
            <div className="zf-update-hour-row">
              <span>每天北京时间</span>
              <input
                id="zf-update-hour"
                type="number"
                min="0"
                max="23"
                step="1"
                value={hour}
                onChange={e => changeHour(e.target.value)}
                onBlur={() => { if (hour === '') setHour('0'); }}
                onKeyDown={e => {
                  if (e.key === '-') {
                    e.preventDefault();
                    setHour('0');
                  } else if (['e', 'E', '+', '.'].includes(e.key)) {
                    e.preventDefault();
                  }
                }}
                aria-label="更新小时"
              />
              <span>点检查并更新</span>
            </div>
          </div>
        )}
      </div>
    </section>}
    {!validContainer(safeContainer) ? <p role="alert" className="zf-form-error">请填写有效的容器名。</p> : <>
    <InstallTask platform="docker" update container={safeContainer}
      hour={updateMode === 'auto' ? safeHour : null} command={updateMode === 'manual' ? once : scheduled} />
    {updateMode === 'manual' ? <>
      <h2>执行手动更新</h2>
      <p>执行将更新容器名为 <code className="zf-command-variable">{safeContainer}</code> 的程序。</p>
      <CodeBlockRuntime lang="bash" code={once} shikiOptions={onceShiki} />
    </> : <>
      <h2>开启自动更新</h2>
      <p>将于每天北京时间 {safeHour} 点更新容器名为 <code className="zf-command-variable">{safeContainer}</code> 的程序。</p>
      <CodeBlockRuntime lang="bash" code={scheduled} shikiOptions={scheduledShiki} />
      <p>要暂停自动更新，执行 <code>docker stop watchducker-zfile</code>。</p>
    </>}
    </>}
  </>;
}

export default function DockerGuide(props) {
  if (!import.meta.env.SSG_MD) return <InteractiveDocker {...props} />;
  if (props.update) return <>
    <p>先执行 <code>docker ps -a</code> 核对容器名和持久化挂载，备份数据库与配置。以下两种方式任选其一，更新工具需要访问 Docker 接口。</p>
    <Update /><Update automatic />
  </>;
  return <>
    <p>以下示例使用 SQLite。数据库、日志、缓存和上传临时文件分别挂载。只将 Docker 接口提供给可信容器，挂载为只读仍可调用 Docker API。</p>
    <h3>docker run</h3>
    <CodeBlockRuntime lang="bash" code={dockerRun(defaults)} />
    <h3>Docker Compose</h3>
    <p>保存为 compose.yaml，在该文件所在目录启动。</p>
    <CodeBlockRuntime lang="yaml" code={compose(defaults)} />
    <CodeBlockRuntime lang="bash" code={'docker compose config -q && docker compose up -d\ndocker compose ps'} />
    <h3>Compose 可选数据库</h3>
    <p>以下是全新安装的独立示例，任选其一替代上面的 SQLite 编排。请在服务器本地的 .env 中设置 ZFILE_DB_PASSWORD，不要将密码发给 AI。切换数据库不会迁移已有数据。</p>
    {['mysql', 'postgres'].map(database => <React.Fragment key={database}>
      <h4>{database === 'mysql' ? 'MySQL 8.4' : 'PostgreSQL 16'}</h4>
      <CodeBlockRuntime lang="yaml" code={compose({
        ...defaults, database, mysqlDir: defaults.rootDir + '/' + database,
      }, { passwordVariable: true })} />
    </React.Fragment>)}
    <p>访问 http://服务器地址:8080 完成初始化。可选的配置文件挂载与环境变量见<a href="/config/config-path#docker">运行目录说明</a>，其他数据库见<a href="/config/config-db">数据库配置</a>。</p>
  </>;
}

function InteractiveDocker({ method, update }) {
  const [form, setForm] = useState(() => ({ ...dockerSession(), password: randomPassword() }));
  const isCompose = method === 'compose';
  const options = { ...form, database: isCompose ? form.database : 'sqlite' };
  const change = (key, value) => setForm((prev) => ({ ...prev, [key]: value }));
  const error = validate(options);
  const reset = () => setForm(prev => ({ ...defaults, expanded: false, resetKey: (prev.resetKey || 0) + 1, password: randomPassword() }));
  if (update) return <Update />;
  return <>
    <DockerSettings form={form} method={method} change={change} reset={reset} error={error}
      regenerate={() => change('password', randomPassword())} />
    {!error && <>
      <InstallTask platform="docker" method={method} options={options} />
      <h2 id="install-command" className="rp-toc-include">启动容器</h2>
      {options.withConfig && <>
        <p>先下载配置模板。已有文件时不会覆盖。</p>
        <CodeBlockRuntime lang="bash" code={downloadConfig(options.configFile)} />
      </>}
      {isCompose && <p>将以下内容保存为 <code>compose.yaml</code>。</p>}
      <CodeBlockRuntime lang={isCompose ? 'yaml' : 'bash'} code={isCompose ? compose(options) : dockerRun(options)} />
      {isCompose && <>
        <p>在文件所在目录执行</p>
        <CodeBlockRuntime lang="bash" code={'docker compose up -d\ndocker compose ps'} />
      </>}
      <p>打开 <code>http://服务器地址:{options.port}</code>，按提示创建管理员。</p>
    </>}
  </>;
}
