import React, { useEffect, useRef, useState } from 'react';
import { useLocation } from '@rspress/core/runtime';
import DockerConfigSteps from './DockerConfigSteps';
import { PathCell } from '../ConfigPathTable';
import { locations, pathMethods } from '../configPaths';
import { Choices } from '../install-wizard/Choices';
import { PLATFORMS } from '../install-wizard/installConfig';
import { PLATFORM_ICONS } from '../install-wizard/PlatformIcons';

const containerPaths = {
  config: '/root/application.properties',
  db: '/root/.zfile-v4/db',
  logs: '/root/.zfile-v4/logs',
  cache: '/root/.zfile-v4/cache',
  tus: '/tmp/tus',
};
const labels = {
  project: '编排文件', config: '配置文件', db: 'SQLite 数据库', logs: '运行日志',
  cache: '缓存目录', tus: '上传临时目录',
};

function Paths({ paths, store }) {
  const docker = Boolean(paths.cache);
  const keys = Object.keys(labels).filter(key => paths[key] && !(store && ['cache', 'tus'].includes(key)));
  const label = key => key === 'config' && docker ? '配置文件（可选）' : labels[key];
  if (import.meta.env.SSG_MD) return <ul>{keys.map(key =>
    <li key={key}>{label(key)} <code>{paths[key]}</code>
      {docker && containerPaths[key] && <> → 容器内 <code>{containerPaths[key]}</code></>}
    </li>)}</ul>;
  return <div className="zf-locations">
    {docker && <div className="zf-location-row zf-location-head" aria-hidden="true">
      <span>用途</span><span>宿主机路径</span><span>容器内路径</span>
    </div>}
    {keys.map(key => <div key={key} className="zf-location-row">
      <strong>{label(key)}</strong>
      <div className="zf-location-host">
        {docker && <small>宿主机</small>}
        <PathCell text={paths[key]} />
      </div>
      {docker && containerPaths[key] && <div className="zf-location-target">
        <small>容器内</small><code>{containerPaths[key]}</code>
      </div>}
    </div>)}
  </div>;
}

const registrations = [
  { id: 'portable', label: '未注册' },
  { id: 'manager', label: '已注册' },
];
const serviceCommands = {
  script: '~/install.sh service',
  linux: 'sudo ./bin/zfile-manager service',
  windows: '"ZFile 管理器.bat" service',
};

function ServiceCheck({ platform }) {
  const prompt = platform === 'script' ? '用安装时的账号' : platform === 'windows'
    ? '在解压目录打开管理员命令提示符（CMD），' : '在安装目录中';
  return <p>不确定时，{prompt}执行 <code>{serviceCommands[platform]} status</code> 查看注册状态。停止服务不会取消注册。</p>;
}

function NativePaths({ platform, paths, registration }) {
  const script = platform === 'script';
  const windows = platform === 'windows';
  const service = registration === 'manager';
  const command = serviceCommands[platform];
  return <>
    {script && <p>用安装时的账号执行 <code>~/install.sh status</code>，查看「安装目录」和「数据目录」。下方以默认安装位置为例。</p>}
    {service && <p>{windows ? '在解压目录打开管理员命令提示符（CMD），' : script ? '用安装时的账号' : '在安装目录中'}执行 <code>{command} status</code>，核对数据库路径和日志目录。</p>}
    <Paths paths={service ? { config: paths.config, db: 'zfile.db.path', logs: 'zfile.log.path' } : paths} />
    {platform === 'linux' && <p>安装目录是解压安装包的位置，默认为 <code>~/zfile-pro</code>。<code>~</code> 指运行命令的用户主目录。</p>}
    {windows && <p>将 <code>{'<解压目录>'}</code> 换成安装包的解压位置。{!service && <><code>%USERPROFILE%</code> 指运行 ZFile 的用户主目录。</>}</p>}
    {service ? <>
      <p>新版管理器注册服务时，会把两个绝对路径写入 <code>application.properties</code>。打开该文件即可查看或修改。<code>zfile.db.path</code> 指向 SQLite 文件，<code>zfile.log.path</code> 指向日志目录。</p>
      <p className="zf-location-note"><strong>从旧版管理器升级？</strong> 先执行 <code>{command} restart</code> 一次，确认原数据正常后再改路径。管理器会沿用原服务的路径，并将旧配置备份到安装目录下的 <code>backup</code>。如果状态中没有路径信息，请先更新安装包中的管理器。{script && <>如果显示的是旧脚本创建的 <code>zfile-pro.service</code>，直接核对配置文件中的路径即可，无需重新注册。</>}</p>
    </> : <p>上表为默认位置。修改过 <code>zfile.db.path</code> 或 <code>zfile.log.path</code> 时，以配置文件中对应的路径为准。</p>}
    <h3>修改配置并重启{service && '服务'}</h3>
    <p><strong>更换 SQLite 文件位置前</strong>，请先{service ? <>执行 <code>{command} stop</code> 停止服务</> : '停止 ZFile'}，备份并复制整个 <code>db</code> 目录到新位置，再按下面的步骤将 <code>zfile.db.path</code> 改为新文件的完整路径。ZFile 不会自动搬迁数据。</p>
    <ol>
      <li>打开安装目录下的 <code>application.properties</code>。如果文件不存在，复制同目录下的 <code>application.properties.example</code> 并去掉 <code>.example</code> 后缀。</li>
      <li>修改所需的配置项并保存。{service && '请使用绝对路径，并确保服务账号有权读写相应目录。'}</li>
      <li>{service ? <>执行 <code>{command} restart</code> 使配置生效。</>
        : windows ? <>双击解压目录下的 <code>ZFile 管理器.bat</code>，通过菜单重启 ZFile。</>
        : script ? <>用安装时的账号执行 <code>~/install.sh restart</code>。</>
        : <>在安装目录中执行 <code>./bin/restart.sh</code>。</>}</li>
    </ol>

  </>;
}

function ServiceGuide({ platform, paths }) {
  const [registration, setRegistration] = useState(null);
  const items = registrations;
  if (import.meta.env.SSG_MD) return <>
    <ServiceCheck platform={platform} />
    {items.map(({ id, label }) => <React.Fragment key={id}>
      <h3>{label}</h3>
      <NativePaths platform={platform} paths={paths} registration={id} />
    </React.Fragment>)}
  </>;
  return <>
    <h3 className="zf-method-heading">是否已注册为系统服务？</h3>
    <Choices label="系统服务注册状态" items={items} value={registration} onChange={setRegistration} />
    {!registration ? <ServiceCheck platform={platform} /> :
      <NativePaths key={registration} platform={platform} paths={paths} registration={registration} />}
  </>;
}

function NasSteps({ platform, paths }) {
  return <>
    <h3>修改配置并重启</h3>
    <ol>
      <li>打开 <code>{paths.config}</code>，修改所需的配置项并保存。</li>
      <li>在{platform === 'synology' ? '群晖「套件中心」' : '飞牛「应用中心」'}找到 ZFile Pro，先停用再启用。</li>
    </ol>
  </>;
}

function DockerNotes() {
  return <>
    <p>要让 ZFile 访问已有的相册或视频目录，请参阅<a href="/config/docker-folders">挂载宿主机目录</a>。</p>
    <p className="zf-location-note">安装向导和一键脚本默认只读挂载 <code>/var/run/docker.sock</code>，用于在后台查看容器详情。即使标记为 <code>:ro</code>，容器仍能调用高权限的 <a href="https://docs.docker.com/engine/security/#docker-daemon-attack-surface">Docker 接口</a>，仅向可信容器开放。</p>
  </>;
}

function Guide({ platform, method }) {
  const paths = locations[method.location];
  if (['script', 'linux', 'windows'].includes(method.location)) {
    return <ServiceGuide platform={platform} paths={paths} />;
  }
  const docker = Boolean(paths.cache);
  return <>
    {docker && <>
      <p>Docker 默认使用镜像内置配置。需要修改时，下面两种方式任选一种。</p>
      {import.meta.env.SSG_MD ? <p>可下载模板，编辑后挂载到容器。也可以用环境变量直接传入配置项，无需下载文件。</p> :
      <div className="zf-config-options">
        <a href="#config-file"><strong>方式一 · 挂载配置文件</strong><span>下载模板，在宿主机编辑并挂载到容器。适合集中管理多项配置。</span></a>
        <a href="#config-env"><strong>方式二 · 使用环境变量</strong><span>把要修改的配置项直接传给容器。只改一两项时，无需下载或挂载配置文件。</span></a>
      </div>}
    </>}
    <Paths paths={paths} store={method.id === 'store'} />
    {docker && <p>配置文件一行是首次挂载的示例。已安装的容器以实际挂载为准。</p>}
    {platform === 'script' && <p><code>~</code> 表示执行安装脚本的用户主目录。安装时改过目录的，请使用当时填写的位置。</p>}
    {platform === 'fnos' && <p>将 <code>{'<编号>'}</code> 换成安装应用时选择的存储空间编号，例如 <code>/vol1</code>。</p>}
    {docker ? <>
      <DockerConfigSteps platform={platform} method={method} paths={paths} target={containerPaths.config} />
      {!import.meta.env.SSG_MD && <DockerNotes />}
    </> : <NasSteps platform={platform} paths={paths} />}
  </>;
}

function PathWizard() {
  const { hash } = useLocation();
  const pendingAnchor = useRef(null);
  const [platform, setPlatform] = useState('script');
  const [methodId, setMethodId] = useState(null);
  function choose(id) {
    setPlatform(id);
    setMethodId(null);
  }
  const methods = pathMethods[platform];
  const method = methods.find(item => item.id === methodId) || methods[0];
  useEffect(() => {
    const id = hash === '#package' ? 'linux' : hash === '#nas' ? 'synology' : hash.slice(1);
    if (['inspect-container', 'config-file', 'config-env', 'recreate', 'rollback'].includes(id)) {
      if (!document.getElementById(id)) {
        pendingAnchor.current = id;
        choose('docker');
      }
      return;
    }
    if (PLATFORMS.some(item => item.id === id)) choose(id);
  }, [hash]);
  // 直达 Docker 章节时，等对应内容渲染完成后再定位。手动切换安装方式时不重复滚动。
  useEffect(() => {
    const id = pendingAnchor.current;
    if (!id || !document.getElementById(id)) return;
    const frame = requestAnimationFrame(() => {
      document.getElementById(id)?.scrollIntoView({ behavior: 'instant' });
      pendingAnchor.current = null;
    });
    return () => cancelAnimationFrame(frame);
  }, [method]);
  return <div className="zf-wizard zf-config-paths">
    <h2 id="paths" className="rp-toc-include">选择安装环境</h2>
    {/* 保留旧文档中的安装包、NAS 锚点，跳转时一并选中对应环境。 */}
    <div id="package">
      <div id="nas">
        <Choices label="安装环境" items={PLATFORMS} icons={PLATFORM_ICONS} value={platform}
          onChange={id => { if (id !== platform) choose(id); }} anchorIds />
      </div>
    </div>
    {methods.length > 1 && <>
      <h3 className="zf-method-heading">{platform === 'script' ? '脚本中选择的安装方式' : '安装方式'}</h3>
      <Choices label="安装方式" items={methods} value={method.id} onChange={setMethodId} />
    </>}
    <h2 id="edit" className="rp-toc-include">默认路径与修改方法</h2>
    <section key={method.location + method.id} className="zf-path-guide">
      <Guide platform={platform} method={method} />
    </section>
  </div>;
}

export default function ConfigPathGuide() {
  if (!import.meta.env.SSG_MD) return <PathWizard />;
  return <>
    {PLATFORMS.map(({ id, label }) => pathMethods[id].map(method =>
      <React.Fragment key={id + method.id}>
        <h2>{label} · {method.label}</h2>
        <Guide platform={id} method={method} />
      </React.Fragment>))}
    <h2>Docker 挂载说明</h2>
    <DockerNotes />
  </>;
}
