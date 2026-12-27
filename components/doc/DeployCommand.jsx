import React, { useMemo, useState } from 'react';
import { CodeBlockRuntime } from '@rspress/core/theme';
import { TaskButton } from '../ai/Assistant';
import { diagnostics, environments, investigation, symptoms } from '../ai/diagnostics';
import { shellPath } from '../install-wizard/commandGenerator';
import { LIST_ZFILE_CONTAINERS } from '../configPaths';

function ContainerLookupHelper() {
  return (
    <details className="zf-inline-help">
      <summary>不确定容器名？查看查询命令</summary>
      <p>在服务器执行以下命令，输出的第一列即为容器名：</p>
      <CodeBlockRuntime lang="bash" code={LIST_ZFILE_CONTAINERS} />
    </details>
  );
}

function TabBar({ label, items, value, onChange }) {
  return (
    <div className="zf-tab-pills" role="tablist" aria-label={label}>
      {items.map((item) => (
        <button
          key={item.id}
          type="button"
          role="tab"
          aria-selected={value === item.id}
          onClick={() => onChange(item.id)}
        >
          {item.label}
        </button>
      ))}
    </div>
  );
}

function ResetAdminView() {
  const tabs = [
    { id: 'docker', label: 'Docker / 面板' },
    { id: 'script', label: '一键脚本' },
    { id: 'linux', label: 'Linux 安装包' },
    { id: 'windows', label: 'Windows' },
  ];
  const [env, setEnv] = useState('docker');
  const [container, setContainer] = useState('zfile-pro');
  const [username, setUsername] = useState('');
  const [directory, setDirectory] = useState('~/zfile-pro');

  const safeContainer = container.trim() || 'zfile-pro';
  const cleanUser = username.trim();
  const userArg = cleanUser ? ` --username ${cleanUser}` : '';
  const dirCmd = shellPath(directory.trim() || '~/zfile-pro');

  const dockerPrefix = 'docker exec -it ';
  const dockerCmd = `${dockerPrefix}${safeContainer} /root/zfile-pro reset-admin${userArg}`;
  const dockerShiki = useMemo(() => ({
    decorations: [{
      start: { line: 0, character: dockerPrefix.length },
      end: { line: 0, character: dockerPrefix.length + safeContainer.length },
      properties: { class: 'zf-code-highlight' },
    }],
  }), [safeContainer.length]);

  const linuxPasswordStdin = `cd ${dirCmd} && if IFS= read -rs -p '输入新密码 ' new_password; then
  printf '\\n'
  printf '%s\\n' "$new_password" | ./zfile/zfile-pro reset-admin${userArg} --password-stdin
fi
unset new_password`;

  return (
    <div className="zf-interactive-box">
      <TabBar label="选择部署方式" items={tabs} value={env} onChange={setEnv} />
      <div className="zf-interactive-body">
        {env === 'docker' && <>
          <div className="zf-inline-controls">
            <label className="zf-inline-field">
              <span>容器名</span>
              <input value={container} onChange={e => setContainer(e.target.value)} placeholder="zfile-pro" spellCheck={false} />
            </label>
            <label className="zf-inline-field">
              <span>新用户名（可选）</span>
              <input value={username} onChange={e => setUsername(e.target.value)} placeholder="默认 admin" spellCheck={false} />
            </label>
          </div>
          <ContainerLookupHelper />
          <CodeBlockRuntime lang="bash" code={dockerCmd} shikiOptions={dockerShiki} />
          <p className="zf-muted-note">面板安装时，应用名和容器名可能不同；旧镜像中的程序文件可能是 <code>/root/zfile</code>，请按实际路径执行。</p>
        </>}
        {env === 'script' && <>
          <div className="zf-inline-controls">
            <label className="zf-inline-field">
              <span>新用户名（可选）</span>
              <input value={username} onChange={e => setUsername(e.target.value)} placeholder="默认 admin" spellCheck={false} />
            </label>
          </div>
          <CodeBlockRuntime lang="bash" code={`~/install.sh reset-admin${userArg}`} />
        </>}
        {env === 'linux' && <>
          <div className="zf-inline-controls">
            <label className="zf-inline-field">
              <span>安装目录</span>
              <input value={directory} onChange={e => setDirectory(e.target.value)} placeholder="~/zfile-pro" spellCheck={false} />
            </label>
            <label className="zf-inline-field">
              <span>新用户名（可选）</span>
              <input value={username} onChange={e => setUsername(e.target.value)} placeholder="默认 admin" spellCheck={false} />
            </label>
          </div>
          <CodeBlockRuntime lang="bash" code={`cd ${dirCmd} && ./bin/reset-admin.sh${userArg}`} />
          <p className="zf-muted-note">没有该脚本时，可执行 <code>./zfile/zfile-pro reset-admin{userArg}</code>。</p>
          <details className="zf-inline-help">
            <summary>手动指定密码（不写入命令历史）</summary>
            <p>也可以先用随机密码登录后在后台修改；如需在终端直接设置密码，执行：</p>
            <CodeBlockRuntime lang="bash" code={linuxPasswordStdin} />
          </details>
        </>}
        {env === 'windows' && <>
          <p>在解压目录双击 <code>ZFile 管理器.bat</code>，选择「重置管理员」。密码直接回车会生成随机密码，也可以隐藏输入两次自定义密码。</p>
          <p>或在命令提示符中执行：</p>
          <CodeBlockRuntime lang="bat" code={`"ZFile 管理器.bat" reset-admin${userArg}`} />
        </>}
      </div>
    </div>
  );
}

function LoginEntryView() {
  const tabs = [
    { id: 'docker', label: 'Docker / 面板' },
    { id: 'linux', label: 'Linux / 一键脚本' },
    { id: 'synology', label: '群晖套件' },
    { id: 'fnos', label: '飞牛应用' },
    { id: 'windows', label: 'Windows' },
  ];
  const [env, setEnv] = useState('docker');
  const [container, setContainer] = useState('zfile-pro');
  const [volume, setVolume] = useState('1');

  const safeContainer = container.trim() || 'zfile-pro';
  const safeVolume = /^[1-9]\d*$/.test(volume.trim()) ? volume.trim() : '1';
  const dockerPrefix = 'docker logs ';
  const dockerCmd = `${dockerPrefix}${safeContainer} 2>&1 | grep 安全登录入口`;
  const dockerShiki = useMemo(() => ({
    decorations: [{
      start: { line: 0, character: dockerPrefix.length },
      end: { line: 0, character: dockerPrefix.length + safeContainer.length },
      properties: { class: 'zf-code-highlight' },
    }],
  }), [safeContainer.length]);

  return (
    <div className="zf-interactive-box">
      <TabBar label="选择部署方式" items={tabs} value={env} onChange={setEnv} />
      <div className="zf-interactive-body">
        {env === 'docker' && <>
          <div className="zf-inline-controls">
            <label className="zf-inline-field">
              <span>容器名</span>
              <input value={container} onChange={e => setContainer(e.target.value)} placeholder="zfile-pro" spellCheck={false} />
            </label>
          </div>
          <ContainerLookupHelper />
          <CodeBlockRuntime lang="bash" code={dockerCmd} shikiOptions={dockerShiki} />
        </>}
        {env === 'linux' && <>
          <CodeBlockRuntime lang="bash" code={'grep 安全登录入口 ~/.zfile-v4/logs/zfile.log'} />
          <p className="zf-muted-note">如果修改过 <code>zfile.log.path</code> 或指定过其他数据目录，请替换为实际日志路径。</p>
        </>}
        {env === 'synology' && <>
          <p>通过 SSH 登录群晖后执行：</p>
          <CodeBlockRuntime lang="bash" code={'grep 安全登录入口 /var/packages/ZFilePro/var/logs/zfile.log'} />
        </>}
        {env === 'fnos' && <>
          <div className="zf-inline-controls">
            <label className="zf-inline-field zf-inline-field--sm">
              <span>存储空间编号</span>
              <input type="number" min="1" max="99" value={volume} onChange={e => setVolume(e.target.value)} aria-label="存储空间编号" />
            </label>
          </div>
          <p>通过 SSH 登录飞牛后执行：</p>
          <CodeBlockRuntime lang="bash" code={`grep 安全登录入口 /vol${safeVolume}/@appdata/im.zhaojun.zfilepro/logs/zfile.log`} />
        </>}
        {env === 'windows' && <>
          <p>用记事本等文本编辑器打开以下文件，搜索「安全登录入口」：</p>
          <CodeBlockRuntime lang="text" code={'%USERPROFILE%\\.zfile-v4\\logs\\zfile.log'} />
        </>}
      </div>
    </div>
  );
}

function LogsView() {
  const [env, setEnv] = useState('docker');
  const [container, setContainer] = useState('zfile-pro');
  const [directory, setDirectory] = useState('~/zfile-pro');
  const [volume, setVolume] = useState('1');
  const [port, setPort] = useState('8080');
  const [issue, setIssue] = useState('启动失败');
  const [remote, setRemote] = useState(false);
  const settings = { container: container.trim(), directory: directory.trim(), volume: volume.trim() };
  const task = origin => investigation(origin, env, issue, port.trim(), settings, remote);
  const result = task('');
  const nas = env === 'synology' || env === 'fnos';
  function changeEnvironment(id) {
    setEnv(id);
    if ((id === 'synology' || id === 'fnos') !== nas) setPort(nas ? '8080' : '8899');
  }
  return <div className="zf-interactive-box zf-diagnosis">
    <TabBar label="选择部署方式" items={environments} value={env} onChange={changeEnvironment} />
    <div className="zf-interactive-body">
      <div className="zf-inline-controls">
        {env === 'docker' && <label className="zf-inline-field"><span>容器名</span>
          <input value={container} onChange={e => setContainer(e.target.value)} spellCheck={false} /></label>}
        {env === 'linux' && <label className="zf-inline-field"><span>安装目录</span>
          <input value={directory} onChange={e => setDirectory(e.target.value)} spellCheck={false} /></label>}
        {env === 'fnos' && <label className="zf-inline-field"><span>存储空间编号</span>
          <input inputMode="numeric" value={volume} onChange={e => setVolume(e.target.value)} /></label>}
        <label className="zf-inline-field"><span>本机端口</span>
          <input inputMode="numeric" value={port} onChange={e => setPort(e.target.value)} /></label>
        <label className="zf-inline-field"><span>遇到的问题</span>
          <select value={issue} onChange={e => setIssue(e.target.value)}>
            {Object.keys(symptoms).map(symptom => <option key={symptom}>{symptom}</option>)}
          </select>
        </label>
      </div>
      {env === 'docker' && <ContainerLookupHelper />}
      {env === 'windows' && <p>在解压目录打开命令提示符。也可以直接在 ZFile 管理器中查看运行状态、环境诊断和日志。</p>}
      {nas && <p>先查看{env === 'fnos' ? '应用中心' : '套件中心'}的失败提示。需要详细日志时，通过 SSH 登录设备。</p>}
      <div className="zf-ai-mode" role="group" aria-label="排查方式">
        <button type="button" aria-pressed={!remote} onClick={() => setRemote(false)}>我自己执行命令</button>
        <button type="button" aria-pressed={remote} onClick={() => setRemote(true)}>AI 可访问服务器</button>
      </div>
      {result ? <>
        <p>{remote ? '让已获授权的 AI 先做以下只读检查，分析原因并提出建议。' :
          '在 ZFile 所在设备上执行以下命令，再把 HTTP 状态和脱敏后的报错片段填入提示词。'}</p>
        <CodeBlockRuntime lang={env === 'windows' ? 'bat' : 'bash'} code={result.checks} />
        <p className="zf-muted-note">不要分享完整日志。请移除登录入口、Cookie、令牌、密码和私人地址。</p>
        <TaskButton label="让 AI 帮我排查" makeText={origin => task(origin).prompt} />
      </> : <p role="alert" className="zf-form-error">请核对端口（1 至 65535）{env === 'docker' ? '和容器名' : env === 'linux' ? '和安装目录（如 ~/zfile-pro）' : env === 'fnos' ? '和存储空间编号' : ''}。</p>}
    </div>
  </div>;
}

const recovery = {
  'reset-admin': [
    ['Docker / 面板', 'docker exec -it zfile-pro /root/zfile-pro reset-admin'],
    ['一键脚本', '~/install.sh reset-admin'],
    ['Linux 安装包', 'cd "$HOME/zfile-pro" && ./bin/reset-admin.sh'],
    ['Windows', '在解压目录打开 ZFile 管理器.bat，选择「重置管理员」。'],
  ],
  'login-entry': [
    ['Docker / 面板', 'docker logs zfile-pro 2>&1 | grep 安全登录入口'],
    ['Linux / 一键脚本', 'grep 安全登录入口 ~/.zfile-v4/logs/zfile.log'],
    ['群晖套件', 'grep 安全登录入口 /var/packages/ZFilePro/var/logs/zfile.log'],
    ['飞牛应用', 'grep 安全登录入口 /vol1/@appdata/im.zhaojun.zfilepro/logs/zfile.log'],
    ['Windows', '在 %USERPROFILE%\\.zfile-v4\\logs\\zfile.log 搜索「安全登录入口」。'],
  ],
};

export default function DeployCommand({ mode }) {
  if (import.meta.env.SSG_MD) return <>
    <p>按实际部署方式选择一组命令。容器名、安装目录、存储空间编号以实际值为准。请在本机查看结果，勿分享密码、登录入口、令牌或完整日志。</p>
    {mode === 'logs' ? environments.map(({ id, label }) => <React.Fragment key={id}>
      <h3>{label}</h3>
      {id === 'windows' && <p>在解压目录打开命令提示符。</p>}
      <CodeBlockRuntime lang={id === 'windows' ? 'bat' : 'bash'} code={diagnostics(id)} />
    </React.Fragment>) : recovery[mode].map(([env, step]) => <p key={env}><strong>{env}</strong>　<code>{step}</code></p>)}
  </>;
  if (mode === 'reset-admin') return <ResetAdminView />;
  if (mode === 'login-entry') return <LoginEntryView />;
  if (mode === 'logs') return <LogsView />;
  return null;
}
