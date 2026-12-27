# ZFile 文档

[ZFile 官方文档](https://docs.zfile.vip) 使用 Rspress 构建。欢迎提交纠错、配置示例和使用教程。

## 本地开发

需要 Node.js `^20.19.0 || >=22.12.0` 和 Yarn 1.22.22。使用 Corepack 安装依赖后，打开 [本地文档站](http://127.0.0.1:3002)。

```bash
corepack yarn install --frozen-lockfile
npm run dev
```

## 构建与测试

```bash
npm run build
npm test
npm run preview
```

构建产物位于 `build/`，包含静态页面、Markdown 和 AI 索引。测试读取构建产物，安装脚本测试还需要 Linux、Python 3 和 Bash。

如需验证旧链接，请使用仓库中的 Dockerfile 和 Nginx 配置运行站点，安装 Playwright Core 和 Chromium 后执行 `node scripts/check-site.mjs <站点地址>`。

## 参与贡献

- 在 `docs/` 中编辑 Markdown 或 MDX。新增页面时同步修改 `sidebar.ts`，保留外部链接使用的章节锚点。
- 截图和配置示例请使用虚构账号、域名和密钥。存储源图标部分来自 [Simple Icons](https://github.com/simple-icons/simple-icons/tree/11.15.0/icons) 和 [SVG Logos](https://github.com/gilbarbara/logos/blob/main/logos/cloudflare-icon.svg)。
- 发布新版时同步更新 [更新日志](docs/changelog.mdx) 和 [版本信息](docs/public/update/latest.json)。`latestVersion` 和 `releaseDate` 应与最新正式版本一致。普通更新放入 `items`，仅授权后可用的更新放入 `proItems`。
- 向 `master` 提交 PR 后会自动构建和测试。官方仓库合并到 `master` 或在该分支手动运行工作流时，检查通过后会发布 Docker 镜像。
