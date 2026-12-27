# 华为云 OBS

选择「华为云 OBS」，按 OBS 控制台信息填写：

| 字段 | 说明 |
| --- | --- |
| AccessKey / SecretKey | 具备该桶访问权限的 AK / SK |
| 区域 | 选择 OBS 桶所属地域，或输入对应 Endpoint |
| 存储空间名称 | 桶名称 |
| 基路径 | `/` 展示整个桶，或填子目录如 `/media` |

首次配置先留空「Bucket 域名 / CDN 加速域名」，测试连接并保存。读写与跨域排查见 [S3 验证与排查](/example/s3#test)。

<details>
<summary>查看华为云 OBS 填写示例</summary>

![华为云 OBS 连接表单](./img/obs-form.webp)

</details>
