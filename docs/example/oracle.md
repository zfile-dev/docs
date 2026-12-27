# Oracle 对象存储

选择「S3通用协议」，在 Oracle Cloud 用户设置中创建 Customer Secret Key（客户密钥）：

1. 分别填入生成的 `Access Key` 和 `Secret Key`。
2. `EndPoint` 填该命名空间与区域的 S3 兼容端点，协议选 `https`，`地域` 填区域标识。
3. 填写桶名称，**域名风格选择「路径风格」**，私有桶保持开启签名下载。
4. 保存后验证列表、下载与上传，跨域或写入异常见 [S3 验证与排查](/example/s3#test)。

端点格式参考 [Oracle S3 兼容接口文档](https://docs.oracle.com/en-us/iaas/Content/Object/Tasks/s3compatibleapi.htm)。
