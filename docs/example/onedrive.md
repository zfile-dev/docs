# OneDrive

适用于个人微软账号和国际版 Microsoft 365。世纪互联用户请看 [OneDrive 世纪互联](/example/onedrive-china)。

## 获取授权 {#authorize}

「应用凭据」已预填 ZFile 内置凭据，「回调地址」保持默认的「本地回调（推荐）」即可：

1. 点击「获取授权 → 前往授权」，登录微软账号并同意授权。
2. 跳转后的本地页面打不开属正常现象，直接复制浏览器地址栏中的**完整网址**。
3. 粘贴回 ZFile 弹窗等待自动换取令牌，测试连接后保存。

如需改用自有 Azure 应用，见 [自建 OneDrive API](/advanced/onedrive-api)。

## 加速域名 {#proxy-domain}

OneDrive / SharePoint 的「加速域名」默认留空。

填写后（如 `https://od.example.com`），ZFile 会把微软返回的下载链接域名替换为你填写的地址（路径与参数不变）。你需要自行部署反向代理或 Worker 将请求转发到微软原始下载域名（可先留空下载一次，从浏览器下载记录中查看真实域名）。

配置加速域名后，不再走「代理下载」（服务器中转）。
