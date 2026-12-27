# WebDAV

将坚果云、Nextcloud、ownCloud、群晖 WebDAV Server、AList / OpenList 等 WebDAV 服务接入为 ZFile 存储源。

:::info 区分 WebDAV 存储源与 WebDAV 服务

如需用 WebDAV 客户端挂载 ZFile 本身，请看 [WebDAV 服务](/advanced/webdav)。

:::

## 常见服务填写示例 {#example}

| 服务 | WebDAV 地址 | 账号 / 密码 |
|---|---|---|
| 坚果云 | `https://dav.jianguoyun.com/dav/` | 注册邮箱 / 在「账户信息 → 安全选项」生成的第三方应用密码 |
| Nextcloud | `https://<域名>/remote.php/dav/files/<用户名>/` | Nextcloud 账号 / 密码或应用密码 |
| 群晖 WebDAV Server | `http://<NAS 地址>:5005/` 或 `https://<NAS 地址>:5006/` | DSM 账号 / 密码 |
| AList / OpenList | `http://<地址>:5244/dav/` | AList 账号 / 密码 |

地址请包含协议、端口与路径；允许匿名访问时账号密码可留空。测试连接后可在「选择路径」点击「浏览」选择基路径。

## 关键增强配置 {#advanced}

- **重定向模式**：默认关闭（下载经 ZFile 中转）。开启后下载直接跳转到 `WebDAV 地址 + 文件路径`，但 ZFile 不会暴露账号密码，仅适用于允许匿名下载的服务。
- **文件复制回退**：控制目标服务不支持 WebDAV `COPY` 命令时的处理方式，见[复制文件](#copy)。

## 复制文件 {#copy}

ZFile 优先使用服务端 `COPY` 命令；若目标服务不支持，可按需选择「文件复制回退」策略：

| 选项 | 说明 |
|---|---|
| 不回退 | 仅调用 `COPY`，不支持则报错 |
| 服务端 COPY+MOVE（默认） | `COPY` 失败时先在同目录复制临时副本再 `MOVE` 到目标位置，不经 ZFile 流量 |
| 流式下载再上传 | 服务端方式均失败时由 ZFile 边下边传（不落盘，但消耗双倍服务器带宽） |

不确定选哪项时，点击下方「探测复制能力」，ZFile 会在基路径创建极小临时文件测试后立即清理，并自动填入推荐策略。

## 常见问题 {#faq}

- **测试连接返回 401**：账号密码错误。坚果云等服务必须使用单独生成的第三方应用密码，不能用网页登录密码。
- **返回 404 或 405**：WebDAV 地址缺少路径部分（如坚果云的 `/dav/`、Nextcloud 的 `/remote.php/dav/files/<用户名>/`）。
- **复制文件失败**：点击「探测复制能力」，或手动改为「流式下载再上传」。
