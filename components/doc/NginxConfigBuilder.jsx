import React, { useMemo, useState } from 'react';
import { CodeBlockRuntime } from '@rspress/core/theme';

const PRESETS = [
  { id: 'local', label: '本机默认 (:8080)', upstream: 'http://127.0.0.1:8080' },
  { id: 'nas', label: '群晖 / 飞牛 (:8899)', upstream: 'http://127.0.0.1:8899' },
  { id: 'docker', label: 'Docker 同网络', upstream: 'http://zfile-pro:8080' },
];

const BODY_LIMITS = [
  { id: '100m', label: '100 MB（推荐）' },
  { id: '500m', label: '500 MB' },
  { id: '0', label: '不限制' },
];

export default function NginxConfigBuilder() {
  const [preset, setPreset] = useState('local');
  const [upstream, setUpstream] = useState('http://127.0.0.1:8080');
  const [bodyLimit, setBodyLimit] = useState('100m');

  const safeUpstream = upstream.trim() || 'http://127.0.0.1:8080';
  const proxyPrefix = '    proxy_pass ';
  const bodyPrefix = '    client_max_body_size ';

  const code = `location / {
${proxyPrefix}${safeUpstream};

    # 转发用户访问的域名、端口和协议
    proxy_set_header Host $host;
    proxy_set_header X-Forwarded-Host $host;
    proxy_set_header X-Forwarded-Port $server_port;
    proxy_set_header X-Forwarded-Proto $scheme;
    proxy_set_header X-Real-IP $remote_addr;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;

    # 上传：大于 ZFile 上传分片大小（默认 40 MB）
${bodyPrefix}${bodyLimit};

    # 直接转发下载响应，避免把大文件写入代理临时目录
    proxy_buffering off;
}`;

  const shikiOptions = useMemo(() => ({
    decorations: [
      {
        start: { line: 1, character: proxyPrefix.length },
        end: { line: 1, character: proxyPrefix.length + safeUpstream.length },
        properties: { class: 'zf-code-highlight' },
      },
      {
        start: { line: 12, character: bodyPrefix.length },
        end: { line: 12, character: bodyPrefix.length + bodyLimit.length },
        properties: { class: 'zf-code-highlight' },
      },
    ],
  }), [safeUpstream.length, bodyLimit.length]);

  if (import.meta.env.SSG_MD) return <>
    <p>以下配置使用本机默认端口。按实际环境选择一个上游地址并替换 proxy_pass。</p>
    <ul>{PRESETS.map(item => <li key={item.id}>{item.label} 用 <code>{item.upstream}</code></li>)}</ul>
    <p>Nginx 在容器内时，127.0.0.1 指向该容器自身。同网络部署请换成实际服务名。上传上限可选 100m、500m 或 0（不限），按实际分片大小调整。</p>
    <CodeBlockRuntime lang="nginx" code={code} />
  </>;
  function selectPreset(item) {
    setPreset(item.id);
    setUpstream(item.upstream);
  }

  return (
    <div className="zf-interactive-box">
      <div className="zf-nginx-controls">
        <div className="zf-setting">
          <span>部署场景</span>
          <div role="radiogroup" aria-label="部署场景" className="zf-segments">
            {PRESETS.map((item) => (
              <label key={item.id}>
                <input
                  type="radio"
                  name="nginx-preset"
                  checked={preset === item.id}
                  onChange={() => selectPreset(item)}
                />
                <span>{item.label}</span>
              </label>
            ))}
          </div>
        </div>
        <div className="zf-setting">
          <label htmlFor="zf-nginx-upstream">上游地址</label>
          <input
            id="zf-nginx-upstream"
            className="zf-mono-input"
            type="text"
            value={upstream}
            spellCheck={false}
            onChange={(e) => {
              const val = e.target.value;
              setUpstream(val);
              const matched = PRESETS.find((p) => p.upstream === val.trim());
              setPreset(matched ? matched.id : 'custom');
            }}
          />
        </div>
        <div className="zf-setting">
          <span>上传上限</span>
          <div role="radiogroup" aria-label="上传上限" className="zf-segments">
            {BODY_LIMITS.map((item) => (
              <label key={item.id}>
                <input
                  type="radio"
                  name="nginx-body-limit"
                  checked={bodyLimit === item.id}
                  onChange={() => setBodyLimit(item.id)}
                />
                <span>{item.label}</span>
              </label>
            ))}
          </div>
        </div>
      </div>
      {preset === 'docker' && (
        <p className="zf-nginx-tip">Nginx 在独立容器内时，<code>127.0.0.1</code> 指向 Nginx 自身。请确保 Nginx 与 ZFile 在同一 Docker 网络，并将 <code>zfile-pro</code> 替换为实际容器名或服务名。</p>
      )}
      <div className="zf-interactive-code">
        <CodeBlockRuntime lang="nginx" code={code} shikiOptions={shikiOptions} />
      </div>
    </div>
  );
}
