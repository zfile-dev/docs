# 阿里云 OSS

在「存储源管理 → 添加存储源」选择「阿里云 OSS」，从 OSS 控制台核对 Bucket 信息：

| 字段 | 说明 |
| --- | --- |
| AccessKey / SecretKey | 有权访问该 Bucket 的 RAM AccessKey ID / Secret |
| 区域 | 选择 Bucket 所属地域，或手动输入对应 Endpoint |
| 存储空间名称 | Bucket 名称（不含域名） |
| 基路径 | `/` 展示整个桶，或指定子目录如 `/photos` |

首次配置建议先留空 CDN 加速域名；若填写内网 Endpoint，需确认浏览器能否直连下载地址，否则请开启「代理下载」。

<details>
<summary>查看阿里云 OSS 填写示例</summary>

![阿里云 OSS 连接表单](./img/oss-form.webp)

</details>

保存后可按 [S3 通用验证与排查](/example/s3#test) 检查读写和跨域配置。
