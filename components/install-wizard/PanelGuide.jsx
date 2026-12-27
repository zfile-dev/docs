import InstallTask from '../ai/InstallTask';
import React, { useState } from 'react';
import { Choices } from './Choices';
import { CodeBlockRuntime } from '@rspress/core/theme';
import Shot from '../doc/Shot';

const store = {
  onepanel: {
    name: '1Panel', version: '2.6.1', path: '应用商店 → 全部', installedPath: '应用商店 → 已安装', button: '确认',
    checks: '展开「高级设置」。用 IP 和端口直接访问时，勾选「端口外部访问」。首次安装时，保留勾选「拉取镜像」。',
    status: '已启动', directory: '/opt/1panel/apps/zfile/zfile/data',
    cache: './data/cache', upload: './data/tus', edit: '高级设置 → 编辑 compose 文件',
  },
  baota: {
    name: '宝塔', version: '13.2.0', path: 'Docker → 应用商店', installedPath: 'Docker → 应用商店 → 已安装', button: '确定',
    checks: '直接用 IP 和端口访问时，域名留空，勾选「允许外部访问」。',
    status: '运行中', directory: '/www/dk_project/dk_app/zfile/zfile',
    cache: '${APP_PATH}/cache', upload: '${APP_PATH}/tus', edit: '编辑模板 → 自定义',
  },
};

function StoreInstall({ platform }) {
  const [access, setAccess] = useState('ip');
  const info = store[platform];
  const domain = platform === 'baota' && access === 'domain';
  const src = '/img/install/' + platform + '/';
  return <>
    <p>以下使用 {info.name} {info.version}。请先在面板中安装并启动 Docker。</p>
    <h2 id="store-search" className="rp-toc-include">1. 搜索 ZFile</h2>
    <p>打开「{info.path}」，搜索 <code>ZFile</code>，点击应用卡片上的「安装」。</p>
    <Shot src={src + '01-search.webp'} alt={info.name + '应用商店的搜索框和安装按钮'} />
    <h2 id="store-config" className="rp-toc-include">2. 设置访问方式</h2>
    {platform === 'baota' &&
      <Choices label="访问方式" items={[{ id: 'ip', label: 'IP 和端口' }, { id: 'domain', label: '直接绑定域名' }]}
        value={access} onChange={setAccess} />}
    {import.meta.env.SSG_MD && platform === 'baota' && <p>如果直接绑定域名，先解析域名并安装 Nginx，填写域名后取消「允许外部访问」。安装后在 Docker 网站中配置 HTTPS。</p>}
    <p>名称填 <code>zfile</code>，端口选一个未占用的端口，本例为 <code>8080</code>。</p>
    {domain ?
      <p>请先<a href="/config/baota-domain#prepare">解析域名并安装 Nginx</a>。在「域名」填自己的域名，例如 <code>pan.example.com</code>，取消勾选「允许外部访问」。</p> :
      <p>{info.checks}</p>}
    <InstallTask platform={platform} method="store" access={domain ? 'domain' : 'ip'} />
    <Shot src={src + (domain ? 'bind.webp' : '02-config.webp')}
      alt={domain ? '已填写域名并关闭外部端口访问' : info.name + '的 ZFile 安装表单，端口 8080，允许外部访问'} width={620} />
    <details>
      <summary>商店模板如何保留缓存、显示容器详情？</summary>
      <p>商店模板已映射数据库、日志和文件。打开「{info.edit}」，在 <code>volumes</code> 下补充下面三行，与原有映射对齐。</p>
      <CodeBlockRuntime lang="yaml" code={`- "${info.cache}:/root/.zfile-v4/cache"
- "${info.upload}:/tmp/tus"
- "/var/run/docker.sock:/var/run/docker.sock:ro"`} />
      <p>最后一行让 ZFile 读取容器信息。Docker 接口权限很高，仅向可信容器开放。已存在的映射无需重复添加。</p>
    </details>
    <h2 id="store-open" className="rp-toc-include">3. 打开网盘</h2>
    {domain ? <>
      <p>点击「确定」，安装完成后进入「Docker → 网站」。确认域名已出现在列表中，状态为「运行中」。</p>
      <Shot src={src + 'bound.webp'} alt="宝塔自动建立了运行中的 Docker 网站" />
      <p>用自己的域名访问。公网登录前，请先<a href="/config/baota-domain#https">配置 HTTPS</a>，无需再建反向代理。</p>
    </> : <>
      <p>点击「{info.button}」。在「{info.installedPath}」看到「{info.status}」后，打开 <code>http://服务器地址:8080</code> 完成初始化。</p>
      <Shot src={src + '03-running.webp'} alt={info.name + '已安装页面中的 ZFile 运行状态和端口'} />
      <p>想改用域名访问？查看<a href={`/config/${platform}-domain`}>{info.name} 域名和 HTTPS 教程</a>。</p>
    </>}
    <p>如果下载镜像超时，请先检查失败任务有没有占用端口或写入数据，再重新安装。</p>
    <h2 id="store-files" className="rp-toc-include">4. 找到文件目录</h2>
    <p>点已安装应用旁的文件夹图标。按本例安装时，数据目录为 <code>{info.directory}</code>。更改过面板安装目录或应用名称时，以容器映射为准。</p>
    <ul>
      <li><code>mnt</code> 放网盘文件。在 ZFile 后台添加「本地存储」，文件路径填 <code>/data/file</code>。</li>
      <li><code>db</code> 保存账号和配置，<code>logs</code> 保存日志。不要把它们作为文件目录分享。</li>
    </ul>
    <aside className="zf-folder-note" aria-label="宿主机目录提示">
      <strong>需要访问服务器上其他目录（无需复制到 <code>mnt</code>）？</strong>
      <p>打开「{info.edit}」，在 <code>volumes</code> 下另加一行，例如 <code className="zf-mount-line">- /srv/photos:/data/photos</code>（左侧换成宿主机目录，ZFile 后台填右侧的 <code>/data/photos</code>）。</p>
      <p><a href={'/config/docker-folders#' + platform}>查看修改挂载的图文步骤 →</a></p>
    </aside>
  </>;
}

function StoreUpdate({ platform }) {
  if (platform === 'baota') return <>
    <h2>1. 拉取新镜像</h2>
    <p>打开「Docker → 容器编排」，选择 ZFile。在配置文件里查看 <code>image</code>，记下镜像名和标签。把原有的配置文件和自定义挂载一起备份。</p>
    <p>进入「Docker → 本地镜像 → 从仓库中拉取」。填写上一步查到的镜像名（如 <code>zhaojun1998/zfile:latest</code>），点击「拉取」并等待完成。</p>
    <Shot src="/img/install/baota/05-pull.webp" alt="宝塔拉取镜像表单，镜像名与原项目一致" width={640} />
    <p>如果原来固定了版本号，请拉取同一仓库的新版本，并在编排里把标签改为目标版本。保存时已自动重建的，可直接检查版本。</p>
    <h2>2. 重建并核对版本</h2>
    <p>打开「Docker → 应用商店 → 已安装」，在 ZFile 卡片中点击「重建」，核对名称后确定。只点「重启」仍会使用旧镜像。</p>
    <Shot src="/img/install/baota/06-rebuild.webp" alt="宝塔已安装应用中的 ZFile 重建按钮" />
    <p>看到「运行中」后，打开原来的地址，用原账号登录。在仪表盘核对实际版本，再检查文件和自定义目录。卡片上的 <code>latest</code> 是镜像标签，升级后也不会显示具体版本号。</p>
  </>;
  return <>
    <h2>在应用商店升级</h2>
    <p>进入「应用商店 → 可升级」，找到 ZFile 并点击「升级」。如果列表中没有新版本，先在「全部」中点击「更新远程应用」。</p>
    <Shot src="/img/install/onepanel/05-update.webp" alt="1Panel 可升级列表中的 ZFile" />
    <p>选择目标版本，勾选「升级前备份应用」和「拉取镜像」。升级会替换 Compose 文件，改过映射时先点击「查看对比」，保留原来的目录。</p>
    <Shot src="/img/install/onepanel/06-backup.webp" alt="选择升级版本并备份应用" width={460} />
    <p>点击「确认」，在提示框中再次确认。升级完成后检查「已安装」中的版本、端口和状态。</p>
    <details>
      <summary>从早期 1Panel 模板升级后出现初始化页面</summary>
      <p>先停止应用。检查旧数据是否仍在 <code>/opt/zfile/data</code>，对比旧版绝对路径和新版相对路径 <code>./data</code>，让 <code>db</code> 指回原来的数据库。旧模板的文件路径可能是 <code>/root/.zfile-v4/mnt</code>，也要与后台存储源路径一致。</p>
    </details>
  </>;
}

export default function PanelGuide({ platform, update }) {
  return update ? <><InstallTask platform={platform} method="store" update /><StoreUpdate platform={platform} /></> : <StoreInstall key={platform} platform={platform} />;
}
