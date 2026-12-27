# 腾讯云 COS

选择「腾讯云 COS」，从 COS 控制台复制存储桶完整名称和所属地域：

1. 填写有权访问该桶的 `SecretId` 和 `SecretKey`。
2. 选择「区域」，「存储空间名称」填写**完整桶名（需保留末尾的 `-APPID`）**。
3. 「基路径」默认 `/`，测试连接并保存。

<details>
<summary>查看腾讯云 COS 填写示例</summary>

![腾讯云 COS 连接表单](./img/cos-form.webp)

</details>

## 自定义域名提示

先留空加速域名确认默认下载正常；配置 CDN 后若返回 `403`，排查 CDN 回源鉴权是否与 ZFile 私有空间签名冲突。读写和跨域排查见 [S3 验证与排查](/example/s3#test)。
