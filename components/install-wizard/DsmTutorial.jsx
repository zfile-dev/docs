import React from 'react';
import { CodeBlockRuntime } from '@rspress/core/theme';
import Shot from '../doc/Shot';
import { compose, defaults } from './commandGenerator';

const yaml = compose({
  ...defaults,
  registry: 'beijing',
  dbDir: '/volume1/docker/zfile/db',
  logDir: '/volume1/docker/zfile/logs',
  cacheDir: '/volume1/docker/zfile/cache',
  uploadDir: '/volume1/docker/zfile/tus',
  folders: [{ slot: 0, source: '/volume1/data', target: '/volume1/data' }],
});

export default function DsmTutorial({ mode }) {
  if (mode === 'update') return <>
    <h2>在 Container Manager 中更新</h2>
    <ol>
      <li>在「映像」中下载该项目使用的最新镜像。如原编排固定了版本号，请同步修改项目里的镜像标签。</li>
      <li>在「项目」中选中原项目，停止后用原配置重新构建。</li>
      <li>启动后打开原地址，确认版本正常。</li>
    </ol>
  </>;
  return <>
    <h2>用 Container Manager 部署</h2>
    <p>适用于可安装 Container Manager 的群晖。以下示例使用 DSM 7.2，访问端口为 <code>8080</code>。</p>
    <h3>1. 准备文件夹</h3>
    <p>在 File Station 中创建 <code>/volume1/docker/zfile</code>，在里面分别建 <code>db</code>、<code>logs</code>、<code>cache</code>、<code>tus</code>。另外准备要分享的文件夹，例如 <code>/volume1/data</code>。</p>
    <h3>2. 新建项目</h3>
    <p>在「套件中心」安装 Container Manager，打开「项目 → 新增」。名称填 <code>zfile</code>，路径选 <code>docker/zfile</code>，来源选「创建 docker-compose.yml」。</p>
    <Shot src="/img/2025/9/6/dsm-install-3.png" alt="在 Container Manager 新增项目" />
    <p>粘贴下面的配置。示例将 <code>/volume1/data</code> 按相同路径挂载进容器，请按实际共享文件夹修改，不需要本地文件时可删除该行；后续新增挂载见<a href="/config/docker-folders#compose">挂载宿主机目录</a>。</p>
    <CodeBlockRuntime lang="yaml" code={yaml} />
    <h3>3. 启动和访问</h3>
    <p>无需设置 Web Station 门户，点击「下一步 → 完成」。项目运行后打开 <code>http://群晖地址:8080</code>，添加本地存储时填 <code>/volume1/data</code>。</p>
  </>;
}
