import React from 'react';
import { Link } from '@rspress/core/theme';
import { storageIcon } from './storageIcons';
import { sidebar } from '../sidebar';

// 按类型给存储源示例分组；名称与链接取自侧边栏「存储源示例配置」，新增页面时只需维护侧边栏和这里的分组
const GROUPS = [
  { title: '本地目录', match: (l) => l === '/example/local' },
  { title: '对象存储（S3 及兼容协议）', match: (l) => /\/(oss|cos|obs|upyun|qiniu|dogecloud|minio|rains3|digitalocean|r2|oracle|b2|s3)$/.test(l) },
  { title: '网盘', match: (l) => /\/(google-drive|115|baidu|clouddrive2|onedrive|onedrive-china|sharepoint|sharepoint-china)$/.test(l) },
  { title: '文件协议', match: (l) => /\/(ftp|sftp|smb|webdav)$/.test(l) },
];

export default function ExampleOverview() {
  const items = sidebar['/'].find((g) => g.link === '/example/')?.items || [];
  const rest = items.filter((it) => !GROUPS.some((g) => g.match(it.link)));
  const groups = [...GROUPS.map((g) => ({ ...g, items: items.filter((it) => g.match(it.link)) })),
    ...(rest.length ? [{ title: '其他', items: rest }] : [])];
  return (
    <div className="zf-example-overview">
      {groups.map((g) => (
        <section key={g.title}>
          <h2 className="rp-toc-include" id={g.title}>
            <a className="rp-header-anchor" aria-hidden="true" href={`#${g.title}`}>#</a>
            {g.title}
          </h2>
          <div className="zf-card-grid">
            {g.items.map((it) => (
              <Link key={it.link} href={it.link} className="zf-card">
                <img className="zf-storage-icon" src={storageIcon(it.link.split('/').pop())} alt="" />
                {it.text}
              </Link>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}
