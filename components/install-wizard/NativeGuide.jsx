import InstallTask from '../ai/InstallTask';
import React, { useState } from 'react';
import { CodeBlockRuntime } from '@rspress/core/theme';
import { validDirectory } from '../ai/diagnostics';
import { scriptInstall } from '../ai/tasks';
import { useSite } from '@rspress/core/runtime';
import { ARCHS, RELEASE } from './installConfig';
import { Choices } from './Choices';
import { linuxInstall, shellPath } from './commandGenerator';

export default function NativeGuide({ platform, update }) {
  const { site } = useSite();
  const [arch, setArch] = useState('amd64');
  const [directory, setDirectory] = useState('~/zfile-pro');
  if (platform === 'windows') return update ? <>
    <h2>用 Windows 管理器更新</h2>
    <InstallTask platform={platform} update />
    <div className="zf-install-steps">
      <section><h3>打开管理器</h3>
        <p>在原安装目录双击 <code>ZFile 管理器.bat</code>，选择「检查更新」。</p>
      </section>
      <section><h3>确认并更新</h3>
        <p>确认新版本后执行更新。更新前的程序和配置会自动备份到 <code>backup</code> 目录，需要时可在管理器里选择回滚。</p>
      </section>
    </div>
    <details className="zf-inline-help">
      <summary>或使用命令行更新</summary>
      <p>在原安装目录的命令提示符中依次执行：</p>
      <p>检查是否有更新：</p>
      <CodeBlockRuntime lang="bat" code={'"ZFile 管理器.bat" update --check'} />
      <p>执行更新操作：</p>
      <CodeBlockRuntime lang="bat" code={'"ZFile 管理器.bat" update'} />
    </details>
  </> : <>
    <h2>Windows 安装</h2>
    <InstallTask platform={platform} />
    <div className="zf-install-steps">
      <section><h3>准备文件</h3>
        <p><a href={RELEASE + '/zfile-pro-release_windows_amd64.zip'}>下载 Windows x64 压缩包</a>，解压到合适的目录。不要直接在压缩包内运行。</p>
      </section>
      <section><h3>启动服务</h3>
        <p>双击 <code>ZFile 管理器.bat</code>，按菜单提示启动 ZFile。</p>
      </section>
      <section><h3>打开站点</h3>
        <p>在这台电脑上打开 <a href="http://localhost:8080">http://localhost:8080</a>。从其他设备访问时，将 <code>localhost</code> 换成这台电脑的 IP 地址。</p>
      </section>
    </div>
  </>;

  if (platform === 'script') {
    const origin = typeof window !== 'undefined' && location.protocol === 'https:' ? location.origin : site.siteOrigin;
    return <>
      <h2>{update ? '使用脚本更新' : '在 Linux 终端运行脚本'}</h2>
      <InstallTask platform={platform} update={update} />
      {update ? <>
        <CodeBlockRuntime lang="bash" code={'~/install.sh update'} />
      </> : <>
        <p>脚本会询问安装方式、目录和端口。选择 Docker 或 Compose 时，请先安装对应工具。</p>
        <CodeBlockRuntime lang="bash" code={scriptInstall(origin)} />
        <p>按提示完成后，打开 <code>http://服务器地址:8080</code>。如果改过端口，请用实际端口。</p>
      </>}
    </>;
  }
  if (update) {
    const trimmed = directory.trim();
    const dirCmd = validDirectory(trimmed) ? shellPath(trimmed) : '';
    return <>
      <h2>用 Linux 管理器更新</h2>
      {!import.meta.env.SSG_MD && <label className="zf-install-dir"><span>安装目录</span>
        <input type="text" value={directory} spellCheck={false} onChange={e => setDirectory(e.target.value)} />
      </label>}
      {dirCmd ? <>
        <InstallTask platform={platform} directory={trimmed} update />
        <p>检查是否有更新。</p>
        <CodeBlockRuntime lang="bash" code={`cd ${dirCmd} && ./bin/update.sh --check`} />
        <p>执行更新操作并查看状态。</p>
        <CodeBlockRuntime lang="bash" code={`cd ${dirCmd} && ./bin/update.sh && ./bin/status.sh`} />
        <details className="zf-inline-help">
          <summary>更新后需要回退版本？</summary>
          <p>在原安装目录执行以下命令回滚（外部数据库请单独恢复到匹配版本）：</p>
          <CodeBlockRuntime lang="bash" code={`cd ${dirCmd} && ./bin/update.sh --rollback`} />
        </details>
      </> : <p className="zf-form-error" role="alert">请填写有效的安装目录，例如 /opt/zfile 或 ~/zfile-pro。</p>}
    </>;
  }
  return <>
    <h2>选择处理器架构</h2>
    <Choices label="处理器架构" items={ARCHS} value={arch} onChange={setArch} />
    <p>执行 <code>uname -m</code>。结果为 <code>x86_64</code> 选 amd64，<code>aarch64</code> 选 arm64。</p>
    <h2>Linux 安装</h2>
    {import.meta.env.SSG_MD && <>
      <p>ARM64 机器执行以下命令。</p>
      <CodeBlockRuntime lang="bash" code={linuxInstall('arm64', directory)} />
      <p>Intel / AMD 64 位机器执行以下命令。</p>
    </>}
    {!import.meta.env.SSG_MD && <label className="zf-install-dir"><span>安装目录</span>
      <input type="text" value={directory} spellCheck={false} onChange={e => setDirectory(e.target.value)} />
    </label>}
    {validDirectory(directory.trim()) ? <>
      <InstallTask platform={platform} directory={directory.trim()} arch={arch} />
      <CodeBlockRuntime lang="bash" code={linuxInstall(arch, directory)} />
    </>
      : <p className="zf-form-error" role="alert">请填写有效的安装目录，例如 /opt/zfile 或 ~/zfile-pro。</p>}
    <p>打开 <code>http://服务器地址:8080</code>。如果希望修改端口，请按<a href="/config/config-port#package">配置文件中的端口设置</a>修改 <code>server.port</code>，然后重启 ZFile。在安装目录中执行 <code>./bin/zfile-manager</code> 可查看状态和日志，也可<a href="/question/systemd-config">配置开机自启</a>。</p>
  </>;
}
