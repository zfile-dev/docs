import React, { useEffect, useMemo, useState } from 'react';
import { CodeBlockRuntime } from '@rspress/core/theme';
import { shellPath } from '../install-wizard/commandGenerator';
import MountDiagram from './MountDiagram';
import Shot from './Shot';

import { TaskButton } from '../ai/Assistant';
import { mountTask, mountPlatforms as PLATFORMS } from '../ai/tasks';
import { validContainer } from '../ai/diagnostics';

const INITIAL_FOLDERS = [{ id: 1, host: '/srv/photos', target: '/data/photos' }];

function VolumePreview({ platform, lines }) {
  const base = platform === 'onepanel' ? './data' : '${APP_PATH}';
  return <div className="zf-volume-preview">
    <div>volumes <span>保留原配置，追加高亮行</span></div>
    <pre>{`volumes:
  - ${base}/db:/root/.zfile-v4/db
  - ${base}/logs:/root/.zfile-v4/logs
  - ${base}/mnt:/data/file`}{lines.map(line =>
      <mark key={line}>{'  ' + line}</mark>)}</pre>
  </div>;
}

function FolderMarkdown() {
  return <>
    <p>宿主机和 Docker 容器各有自己的根目录。容器默认看不到宿主机上的文件，配置目录映射后，双方可以通过各自的路径访问同一份文件。以 <code>/srv/photos:/data/photos</code> 为例，冒号左侧的 <code>/srv/photos</code> 是宿主机上保存原文件的目录。冒号右侧的 <code>/data/photos</code> 是容器内路径。在 ZFile 添加本地存储时，把它填入「文件路径」。只挂载需要共享的目录，保留原有数据库和日志映射。</p>
    <h2>按安装方式添加挂载</h2>
    <ul>
      <li>1Panel 应用商店 → 已安装 → ZFile → 参数 → 编辑 → 高级设置 → 编辑 compose 文件。在 <code>./data/mnt:/data/file</code> 后追加 <code>- /srv/photos:/data/photos</code>，确认重建。</li>
      <li>宝塔 Docker → 容器编排 → ZFile → 配置文件。在 <code>{'${APP_PATH}/mnt:/data/file'}</code> 后追加同一行，保存并重建编排。</li>
      <li>Docker Compose 或群晖在原服务的 volumes 下追加同一行。用项目管理器重新构建，或在原目录运行 <code>docker compose config -q &amp;&amp; docker compose up -d</code>。</li>
      <li>docker run 在原命令的镜像名前加 <code>-v /srv/photos:/data/photos</code>，保留原配置并重新创建容器。仅重启无法新增挂载。</li>
    </ul>
    <h2>在 ZFile 中添加本地存储</h2>
    <p>打开「存储源管理 → 添加存储源 → 本地存储」，文件路径填 <code>/data/photos</code>，测试连接后保存。每组挂载分别添加存储源。找不到文件时，用 docker inspect 检查 Mounts 中的 Source 和 Destination，并检查读写权限。</p>
  </>;
}

function PlusIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 5v14M5 12h14" />
    </svg>
  );
}

function TrashIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M3 6h18M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7" />
    </svg>
  );
}

export default function DockerFolderGuide() {
  return import.meta.env.SSG_MD ? <FolderMarkdown /> : <InteractiveGuide />;
}

function InteractiveGuide() {
  const [platform, setPlatform] = useState('onepanel');
  const [folders, setFolders] = useState(INITIAL_FOLDERS);
  const [nextId, setNextId] = useState(2);
  const [containerName, setContainerName] = useState('zfile-pro');

  useEffect(() => {
    const sync = () => {
      const hash = location.hash.slice(1);
      if (PLATFORMS.some((p) => p.id === hash)) setPlatform(hash);
    };
    sync();
    window.addEventListener('hashchange', sync);
    return () => window.removeEventListener('hashchange', sync);
  }, []);

  function updateHost(id, value) {
    setFolders((prev) => prev.map((row) => {
      if (row.id !== id) return row;
      const syncTarget = row.target === row.host || !row.target;
      return { ...row, host: value, ...(syncTarget ? { target: value } : {}) };
    }));
  }

  function updateTarget(id, value) {
    setFolders((prev) => prev.map((row) => (row.id === id ? { ...row, target: value } : row)));
  }

  function addFolder() {
    setFolders((prev) => [...prev, { id: nextId, host: '', target: '' }]);
    setNextId((n) => n + 1);
  }

  function removeFolder(id) {
    setFolders((prev) => (prev.length > 1 ? prev.filter((row) => row.id !== id) : prev));
  }

  const mounts = folders.map(({ host, target }) => ({
    host: host.trim().replace(/\/+$/, ''),
    target: target.trim().replace(/\/+$/, ''),
  }));
  const invalid = mounts.findIndex(({ host, target }) => [host, target].some(path =>
    !path.startsWith('/') || /[:$\x00-\x1f]/.test(path) || path.split('/').some(part => part === '.' || part === '..')));
  const error = invalid >= 0 ? `请补全第 ${invalid + 1} 组的两个绝对路径。请勿使用根目录、相对目录、冒号或美元符号。`
    : new Set(mounts.map(m => m.target)).size !== mounts.length ? '请为每组挂载指定不同的容器内路径。' : '';
  const safeName = containerName.trim() || 'zfile-pro';
  const invalidName = !validContainer(safeName);
  const specs = mounts.map(({ host, target }) => host + ':' + target);
  const yamlLines = specs.map(spec => '- ' + (/\s#/.test(spec) ? "'" + spec.replaceAll("'", "''") + "'" : spec));
  const yamlMountLines = yamlLines.join('\n');
  const runMountFlags = specs.map(spec => '-v ' + (/^[\w./:-]+$/.test(spec) ? spec : shellPath(spec))).join(' \\\n');

  const composeSnippet = [
    'services:',
    '  zfile:',
    '    volumes:',
    '      # 保留已有的数据库、日志、缓存和上传临时目录映射',
    ...yamlLines.map(line => '      ' + line),
  ].join('\n');

  const composeShiki = {
    decorations: yamlLines.map((text, index) => ({
      start: { line: 4 + index, character: 6 },
      end: { line: 4 + index, character: 6 + text.length },
      properties: { class: 'zf-code-highlight' },
    })),
  };

  const stopCmd = `docker stop ${safeName} && docker rename ${safeName} ${safeName}-old`;
  const inspectPrefix = `docker inspect -f '{{range .Mounts}}{{printf "宿主机: %-32s -> 容器内: %s\\n" .Source .Destination}}{{end}}' `;
  const inspectCmd = inspectPrefix + safeName;
  const inspectShiki = useMemo(() => ({
    decorations: [{
      start: { line: 0, character: inspectPrefix.length },
      end: { line: 0, character: inspectPrefix.length + safeName.length },
      properties: { class: 'zf-code-highlight' },
    }],
  }), [safeName.length]);

  return (
    <div className="zf-folder-guide">
      <MountDiagram mounts={error ? [] : mounts} />

      <h2 id="mount" className="rp-toc-include">第一步：按部署方式添加挂载</h2>
      <div className="zf-interactive-box">
        <div className="zf-tab-pills" role="tablist" aria-label="选择部署方式">
          {PLATFORMS.map((item) => (
            <button
              key={item.id}
              id={item.id}
              type="button"
              role="tab"
              aria-selected={platform === item.id}
              onClick={() => setPlatform(item.id)}
            >
              {item.label}
            </button>
          ))}
        </div>

        <div className="zf-mount-editor" aria-label="填写要挂载的目录">
          <div className="zf-mount-editor__head">
            <span>填写要挂载的目录</span>
            <button type="button" className="zf-mount-add" onClick={addFolder}>
              <PlusIcon />
              添加目录
            </button>
          </div>
          <div className="zf-mount-rows">
            <div className="zf-mount-row zf-mount-row--head" aria-hidden="true">
              <span>宿主机目录</span>
              <span />
              <span>ZFile 容器内路径</span>
              <span />
            </div>
            {folders.map((row, index) => (
              <div className="zf-mount-row" key={row.id}>
                <label><span>宿主机目录</span><input
                  type="text" autoComplete="off"
                  aria-label={'宿主机目录 ' + (index + 1)}
                  value={row.host}
                  placeholder={index === 0 ? '/srv/photos' : '/mnt/media'}
                  spellCheck={false}
                  onChange={(e) => updateHost(row.id, e.target.value)}
                /></label>
                <span className="zf-mount-row__arrow" aria-hidden="true">→</span>
                <label><span>ZFile 容器内路径</span><input
                  type="text" autoComplete="off"
                  aria-label={'ZFile 容器内路径 ' + (index + 1)}
                  value={row.target}
                  placeholder={index === 0 ? '/data/photos' : '/data/media'}
                  spellCheck={false}
                  onChange={(e) => updateTarget(row.id, e.target.value)}
                /></label>
                <button
                  type="button"
                  className="zf-mount-del"
                  disabled={folders.length <= 1}
                  aria-label={'移除目录 ' + (index + 1)}
                  title="移除这一行"
                  onClick={() => removeFolder(row.id)}
                >
                  <TrashIcon />
                </button>
              </div>
            ))}
          </div>
          {error && <div role="alert">{error}</div>}
        </div>

        {!error && <div className="zf-interactive-body">
          {platform === 'run' && (
            <div className="zf-inline-controls">
              <label className="zf-inline-field">
                <span>原容器名</span>
                <input autoComplete="off" value={containerName} onChange={(e) => setContainerName(e.target.value)} placeholder="zfile-pro" spellCheck={false} />
              </label>
            </div>
          )}
          {invalidName && platform !== 'run' && <p role="alert">请在常见问题排查中核对容器名，再生成 AI 提示词。</p>}
          {!invalidName && <TaskButton label="交给 AI 修改" makeText={origin => mountTask(origin, {
            platform, mounts, container: platform === 'run' || safeName !== 'zfile-pro' ? safeName : '',
          })} />}
          {platform === 'onepanel' && (
            <div className="zf-split-steps">
              <div className="zf-split-step">
                <div className="zf-split-step__text">
                  <span className="zf-step-num">1</span>
                  <div>
                    <strong>进入应用参数编辑</strong>
                    <p>打开「应用商店 → 已安装」，找到 ZFile，点击「参数 → 编辑」。</p>
                  </div>
                </div>
                <div className="zf-split-step__media">
                  <Shot src="/img/install/onepanel/07-parameters.webp" alt="1Panel 已安装应用中的参数入口" />
                </div>
              </div>

              <div className="zf-split-step">
                <div className="zf-split-step__text">
                  <span className="zf-step-num">2</span>
                  <div>
                    <strong>在 Compose 中增加挂载</strong>
                    <p>展开「高级设置」，勾选「编辑 compose 文件」。在 <code>./data/mnt:/data/file</code> 下方添加（保留原有映射）：</p>
                    <CodeBlockRuntime lang="yaml" code={yamlMountLines} />
                  </div>
                </div>
                <div className="zf-split-step__media zf-split-step__media--stack">
                  <Shot src="/img/install/onepanel/07-edit.webp" alt="已勾选编辑 compose 文件" width={345} />
                  <VolumePreview platform={platform} lines={yamlLines} />
                </div>
              </div>

              <div className="zf-split-step zf-split-step--full">
                <div className="zf-split-step__text">
                  <span className="zf-step-num">3</span>
                  <div>
                    <strong>重建生效</strong>
                    <p>点击「确认」并在重建提示框中再次确认。等待状态变为「已启动」，再前往<a href="#zfile">第二步添加本地存储</a>。以后升级应用时若提示替换 Compose 文件，请先点「查看对比」保留自定义挂载。</p>
                  </div>
                </div>
              </div>
            </div>
          )}

          {platform === 'baota' && (
            <div className="zf-split-steps">
              <div className="zf-split-step">
                <div className="zf-split-step__text">
                  <span className="zf-step-num">1</span>
                  <div>
                    <strong>打开容器编排配置</strong>
                    <p>进入「Docker → 容器编排」，选中 ZFile 项目，查看右侧「配置文件」里的 <code>docker-compose</code> 编辑区。</p>
                  </div>
                </div>
                <div className="zf-split-step__media">
                  <Shot src="/img/install/baota/07-parameters.webp" alt="宝塔 Docker 的容器编排与配置文件位置" />
                </div>
              </div>

              <div className="zf-split-step">
                <div className="zf-split-step__text">
                  <span className="zf-step-num">2</span>
                  <div>
                    <strong>在 <code>volumes</code> 下追加挂载</strong>
                    <p>在 <code>{'${APP_PATH}/mnt:/data/file'}</code> 下方添加（保留原有的 <code>{'${APP_PATH}'}</code>，无需改动下方 <code>.env</code>）：</p>
                    <CodeBlockRuntime lang="yaml" code={yamlMountLines} />
                  </div>
                </div>
                <div className="zf-split-step__media">
                  <VolumePreview platform={platform} lines={yamlLines} />
                </div>
              </div>

              <div className="zf-split-step zf-split-step--full">
                <div className="zf-split-step__text">
                  <span className="zf-step-num">3</span>
                  <div>
                    <strong>保存并等待运行</strong>
                    <p>点击「保存」，确认重启容器编排。等待状态显示「运行中」，再前往<a href="#zfile">第二步添加本地存储</a>。如旧版宝塔保存后未自动重建，请手动点击「重建」。</p>
                  </div>
                </div>
              </div>
            </div>
          )}

          {platform === 'compose' && (
            <div className="zf-compose-split">
              <div className="zf-compose-col">
                <p><strong>1. 编辑原项目的 Compose 文件</strong>，在 <code>volumes</code> 下追加挂载（保留其他原有配置）：</p>
                <CodeBlockRuntime lang="yaml" code={composeSnippet} shikiOptions={composeShiki} />
              </div>
              <div className="zf-compose-col">
                <p><strong>2. 应用变更</strong>：在原文件所在目录执行以下命令重新构建：</p>
                <CodeBlockRuntime lang="bash" code={'docker compose config -q && docker compose up -d'} />
                <p className="zf-muted-note">
                  群晖用户可在 Container Manager 中修改项目配置后重新构建，宿主机路径通常形如 <code>/volume1/photo</code>。完成后进入<a href="#zfile">第二步</a>。
                </p>
              </div>
            </div>
          )}

          {platform === 'run' && (
            <div className="zf-run-steps">
              <p>单独执行 <code>docker restart</code> 不会新增挂载，需要用补充参数后的原命令重新创建容器：</p>
              <p><strong>1.</strong> 在原 <code>docker run</code> 命令的镜像名前加上这些参数（保留原有端口、数据库等映射）：</p>
              <CodeBlockRuntime lang="bash" code={runMountFlags} />
              <p><strong>2.</strong> 先停止旧容器并改名备份，再执行修改后的完整 <code>docker run</code> 命令：</p>
              {invalidName ? <p role="alert">请填写有效的容器名。</p> : <CodeBlockRuntime lang="bash" code={stopCmd} />}
              <p className="zf-muted-note">确认新容器能正常登录、原有数据完好后，再清理旧容器 <code>{safeName}-old</code>，然后进入<a href="#zfile">第二步</a>。</p>
            </div>
          )}
        </div>}
      </div>

      <h2 id="zfile" className="rp-toc-include">第二步：在 ZFile 中添加本地存储</h2>
      <div className="zf-split-steps zf-split-steps--standalone">
        <div className="zf-split-step">
          <div className="zf-split-step__text">
            <span className="zf-step-num">1</span>
            <div>
              <strong>填写容器内路径并测试连接</strong>
              <p>
                进入后台「存储源管理 → 添加存储源」，选择「本地存储」。每个目录单独添加一个存储源，按示意填写「文件路径」，点击「测试连接」。
              </p>
            </div>
          </div>
          <div className="zf-split-step__media">
            {error ? <a href="#mount">请先补全目录映射</a> : <div className="zf-storage-preview">
              {mounts.map(({ host, target }, index) => (
                <div key={target}>
                  <strong>本地存储{mounts.length > 1 && ' ' + (index + 1)} · 填写示意</strong>
                  <span>文件路径</span><code>{target}</code>
                  <small>对应宿主机目录 <b>{host}</b></small>
                </div>
              ))}
            </div>}
          </div>
        </div>

        <div className="zf-split-step">
          <div className="zf-split-step__text">
            <span className="zf-step-num">2</span>
            <div>
              <strong>保存并验证浏览</strong>
              <p>点击「下一步 → 保存设置」，回到首页即可看到宿主机目录中的原有文件。需要开放给其他用户时，请检查<a href="/example/local#permissions">本地存储的访问权限</a>。</p>
            </div>
          </div>
          <div className="zf-split-step__media">
            <Shot src="/img/install/photos-list.webp" alt="原来的我的文件与新增的家庭相册可以分别打开" />
          </div>
        </div>
      </div>

      <h2 id="check" className="rp-toc-include">常见问题排查</h2>
      <div className="zf-three-cards">
        <section className="zf-clean-card">
          <h3>找不到目录</h3>
          <p>核对是否编辑了正确的项目并已重建容器。用下方命令检查输出中是否出现{error ? '对应的挂载' : <code>宿主机: {mounts[0].host} -&gt; 容器内: {mounts[0].target}</code>}。</p>
        </section>
        <section className="zf-clean-card">
          <h3>目录为空</h3>
          <p>检查宿主机路径拼写与大小写（路径写错时 Docker 会自动创建同名空目录）。挂载外接盘或网络盘时，先确认宿主机已挂载。</p>
        </section>
        <section className="zf-clean-card">
          <h3>只能看、不能上传</h3>
          <p>检查容器能否写入宿主机目录，再确认当前 ZFile 用户拥有上传权限。</p>
        </section>
      </div>
      <div className="zf-inspect-box">
        <div className="zf-inline-controls">
          <label className="zf-inline-field">
            <span>查看容器已挂载目录（容器名）</span>
            <input autoComplete="off" value={containerName} onChange={(e) => setContainerName(e.target.value)} placeholder="zfile-pro" spellCheck={false} />
          </label>
        </div>
        {invalidName ? <p role="alert">请填写有效的容器名。</p> : <CodeBlockRuntime lang="bash" code={inspectCmd} shikiOptions={inspectShiki} />}
      </div>
    </div>
  );
}
