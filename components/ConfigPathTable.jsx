import React, { useRef, useState } from 'react';
import { locations } from './configPaths';
import { Link } from '@rspress/core/theme';

/**
 * 各部署方式下配置文件 / 数据库 / 日志的默认位置，集中维护，供多个页面复用。
 *
 * 用法：<ConfigPathTable columns={['config', 'db', 'logs']} />
 *   columns 可选 'config' | 'db' | 'logs'，默认全部显示。
 */
const COLUMNS = {
  config: '配置文件',
  db: '数据库（SQLite）',
  logs: '日志',
};

const GROUPS = [
  { id: 'all', label: '全部' },
  { id: 'script', label: '一键脚本' },
  { id: 'docker', label: 'Docker' },
  { id: 'linux', label: 'Linux' },
  { id: 'windows', label: 'Windows' },
  { id: 'nas', label: '群晖 / 飞牛' },
  { id: 'panel', label: '1Panel / 宝塔' },
];

const ROWS = [
  {
    group: 'linux',
    label: 'Linux 安装包',
    link: '/install/guide?platform=linux',
    config: locations.linux.config + '（从 .example 复制）',
    db: locations.linux.db,
    logs: locations.linux.logs,
  },
  {
    group: 'script',
    label: '一键脚本 · Docker',
    link: '/install/guide?platform=script',
    config: '未映射，使用镜像内置配置',
    db: locations.scriptRun.db + '（安装时可修改）',
    logs: locations.scriptRun.logs + '（安装时可修改）',
  },
  {
    group: 'script',
    label: '一键脚本 · Compose',
    link: '/install/guide?platform=script',
    config: locations.scriptCompose.project,
    db: locations.scriptCompose.db,
    logs: locations.scriptCompose.logs,
  },
  {
    group: 'windows',
    label: 'Windows',
    link: '/install/guide?platform=windows',
    config: locations.windows.config + '（从 .example 复制）',
    db: locations.windows.db,
    logs: locations.windows.logs,
  },
  {
    group: 'docker',
    label: '安装向导 · Docker / Compose',
    link: '/install/guide?platform=docker',
    config: locations.docker.config + '（可选）',
    db: locations.docker.db,
    logs: locations.docker.logs,
  },
  {
    group: 'panel',
    label: '1Panel 应用商店',
    link: '/install/guide?platform=onepanel#store-files',
    config: '默认使用镜像内配置',
    db: locations.onepanel.db,
    logs: locations.onepanel.logs,
  },
  {
    group: 'panel',
    label: '宝塔应用商店',
    link: '/install/guide?platform=baota#store-files',
    config: '默认使用镜像内配置',
    db: locations.baota.db,
    logs: locations.baota.logs,
  },
  {
    group: 'nas',
    label: '群晖 DSM 套件',
    link: '/install/guide?platform=synology',
    config: locations.synology.config,
    db: locations.synology.db,
    logs: locations.synology.logs,
  },
  {
    group: 'nas',
    label: '飞牛 fnOS 应用',
    link: '/install/guide?platform=fnos',
    config: locations.fnos.config,
    db: locations.fnos.db,
    logs: locations.fnos.logs,
  },
];

function extractCopyablePath(text) {
  const clean = text.split('（')[0].trim();
  if (/^[~/%\<]|^[A-Za-z]:\\/.test(clean)) return clean;
  return null;
}

export function PathCell({ text }) {
  const [copied, setCopied] = useState(false);
  const timer = useRef();
  const copyValue = extractCopyablePath(text);

  async function copy() {
    if (!copyValue) return;
    try {
      await navigator.clipboard.writeText(copyValue);
      setCopied(true);
      clearTimeout(timer.current);
      timer.current = setTimeout(() => setCopied(false), 1500);
    } catch {}
  }

  return (
    <span className="zf-path-cell">
      <code>{text}</code>
      {copyValue && (
        <button
          type="button"
          className="zf-path-copy"
          onClick={copy}
          aria-label={'复制路径 ' + copyValue}
          title={copied ? '已复制' : '复制路径'}
        >
          {copied ? (
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="m5 12 4 4 10-10" />
            </svg>
          ) : (
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M9 9h11v12H9zM15 6V3H4v12h2" />
            </svg>
          )}
        </button>
      )}
    </span>
  );
}

export default function ConfigPathTable({ columns = ['config', 'db', 'logs'] }) {
  const [group, setGroup] = useState('all');
  const visibleRows = group === 'all' ? ROWS : ROWS.filter((r) => r.group === group);
  return (
    <div className="zf-path-table">
      {!import.meta.env.SSG_MD && <div className="zf-tab-pills zf-tab-pills--compact" role="tablist" aria-label="按部署方式筛选路径">
        {GROUPS.map((item) => (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={group === item.id}
            onClick={() => setGroup(item.id)}
          >
            {item.label}
          </button>
        ))}
      </div>}
      <table>
        <thead>
          <tr>
            <th>部署方式</th>
            {columns.map((c) => <th key={c}>{COLUMNS[c]}</th>)}
          </tr>
        </thead>
        <tbody>
          {visibleRows.map((r) => (
            <tr key={r.label}>
              <td><Link href={r.link}>{r.label}</Link></td>
              {columns.map((c) => (
                <td key={c} data-label={COLUMNS[c]}>
                  <PathCell text={r[c]} />
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
