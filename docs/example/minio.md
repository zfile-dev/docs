# MinIO

选择「MINIO」。注意「服务地址」需填写 **S3 API 端口**（常见 `9000`），而不是 Web 控制台端口（常见 `9001`）。

| 字段 | 说明 |
| --- | --- |
| 服务地址 | 含协议与 API 端口（如 `http://minio:9000`，Docker 同网络可用服务名） |
| AccessKey / SecretKey | MinIO 访问密钥对 |
| 存储空间名称 | 已创建的 Bucket 名称 |
| 地域 | 与 MinIO 服务端配置一致（默认 `minio`） |
| 基路径 | `/` 或指定子目录 |

若「服务地址」填的是内网 IP 或 Docker 服务名，浏览器通常无法直接访问该地址下载/预览：请配置浏览器可达的「Bucket 域名 / CDN 加速域名」，或开启「代理下载」。

<details>
<summary>查看 MinIO 填写示例</summary>

![MinIO 连接表单](./img/minio-form.webp)

</details>
