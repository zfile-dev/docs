# DigitalOcean Spaces

选择「S3通用协议」，在 DigitalOcean 控制台生成 Spaces Access Key：

| 字段 | 示例 |
| --- | --- |
| EndPoint | `nyc3.digitaloceanspaces.com`（将 `nyc3` 替换为 Space 所在区域） |
| EndPoint 协议 | `https` |
| 存储空间名称 | Space 名称 |
| 域名风格 | 虚拟主机风格 |

填好密钥后先不配 CDN 域名，保存后按 [S3 验证与排查](/example/s3#test) 测试读写。端点说明见 [DigitalOcean 官方文档](https://docs.digitalocean.com/products/spaces/reference/s3-sdk-examples/)。
