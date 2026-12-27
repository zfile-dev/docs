import type { Sidebar } from "@rspress/core";

export const sidebar: Sidebar = {
  "/": [
    {
      "text": "快速开始",
      "link": "/"
    },
    {
      "text": "安装向导",
      "tag": "推荐",
      "link": "/install/guide"
    },
    {
      "text": "版本对比",
      "link": "/editions"
    },
    {
      "text": "部署与配置",
      "collapsible": true,
      "collapsed": true,
      "items": [
        {
          "text": "配置文件与运行目录",
          "tag": "必看",
          "link": "/config/config-path"
        },
        { "text": "Docker 容器访问宿主机配置", "link": "/config/docker-folders" },
        { "text": "1Panel 域名与 HTTPS", "link": "/config/onepanel-domain" },
        { "text": "宝塔域名与 HTTPS", "link": "/config/baota-domain" },
        {
          "text": "启动端口",
          "link": "/config/config-port"
        },
        {
          "text": "数据库配置",
          "link": "/config/config-db"
        },
        {
          "text": "Debug 模式（旧版本）",
          "link": "/config/config-debug"
        }
      ]
    },
    {
      "text": "高级功能",
      "collapsible": true,
      "collapsed": true,
      "items": [
        { "text": "存储源挂载路径", "link": "/advanced/mount-path" },
        { "text": "使用 AI 管理 ZFile（MCP）", "link": "/advanced/mcp" },
        {
          "text": "自建 Google Drive API",
          "link": "/advanced/google-drive-api"
        },
        {
          "text": "自建 OneDrive API",
          "link": "/advanced/onedrive-api"
        },
        {
          "text": "自建 OnlyOffice",
          "link": "/advanced/only-office"
        },
        {
          "text": "WebDAV 服务",
          "link": "/advanced/webdav"
        },
        {
          "text": "第三方存储驱动",
          "link": "/advanced/third-party-driver"
        },
      ]
    },
    {
      "text": "常见问题",
      "collapsible": true,
      "collapsed": true,
      "items": [
        {
          "text": "开机自启与系统服务",
          "link": "/question/systemd-config"
        },
        {
          "text": "备份与迁移数据",
          "link": "/question/backup"
        },
        {
          "text": "启动失败或无法访问",
          "link": "/question/start-fail"
        },
        {
          "text": "运行多个 ZFile 实例",
          "link": "/question/run-multiple-instance"
        },
        {
          "text": "Nginx 反向代理",
          "link": "/question/nginx-proxy-config"
        },
        {
          "text": "忘记管理员密码",
          "link": "/question/reset-password"
        },
        {
          "text": "忘记安全登录入口",
          "link": "/question/forget-secure-login-entry"
        },
        {
          "text": "上传失败或提示 413",
          "link": "/question/upload-fail"
        },
        {
          "text": "文件名乱码",
          "link": "/question/garbled"
        },
        {
          "text": "前后端分离部署",
          "link": "/question/separation-of-front-end-and-backend"
        }
      ]
    },
    {
      "text": "存储源类型对比",
      "link": "/storage-type"
    },
    {
      "text": "存储源示例配置",
      "tag": "常用",
      "collapsible": true,
      "collapsed": true,
      "items": [
        { "text": "本地存储", "link": "/example/local" },
        {
          "text": "阿里云 OSS",
          "link": "/example/oss"
        },
        {
          "text": "腾讯云 COS",
          "link": "/example/cos"
        },
        {
          "text": "华为云 OBS",
          "link": "/example/obs"
        },
        {
          "text": "又拍云",
          "link": "/example/upyun"
        },
        {
          "text": "七牛云",
          "link": "/example/qiniu"
        },
        {
          "text": "MINIO",
          "link": "/example/minio"
        },
        { "text": "多吉云", "link": "/example/dogecloud" },
        {
          "text": "雨云 RainS3",
          "link": "/example/rains3"
        },
        {
          "text": "DigitalOcean Spaces",
          "link": "/example/digitalocean"
        },
        {
          "text": "Cloudflare R2",
          "link": "/example/r2"
        },
        {
          "text": "Oracle 对象存储",
          "link": "/example/oracle"
        },
        {
          "text": "Backblaze（b2）",
          "link": "/example/b2"
        },
        {
          "text": "S3 或其他兼容 S3 的服务",
          "link": "/example/s3"
        },
        {
          "text": "OneDrive",
          "link": "/example/onedrive"
        },
        {
          "text": "OneDrive (世纪互联)",
          "link": "/example/onedrive-china"
        },
        {
          "text": "SharePoint",
          "link": "/example/sharepoint"
        },
        {
          "text": "SharePoint (世纪互联)",
          "link": "/example/sharepoint-china"
        },
        { "text": "Google Drive", "link": "/example/google-drive" },
        { "text": "115 网盘", "link": "/example/115" },
        { "text": "百度网盘", "link": "/example/baidu" },
        { "text": "CloudDrive2", "link": "/example/clouddrive2" },
        {
          "text": "FTP",
          "link": "/example/ftp"
        },
        {
          "text": "SFTP",
          "link": "/example/sftp"
        },
        {
          "text": "SMB",
          "link": "/example/smb"
        },
        {
          "text": "WebDAV",
          "link": "/example/webdav"
        }
      ],
      "link": "/example/"
    },
    {
      "text": "更新日志",
      "link": "/changelog"
    },
    {
      "text": "服务器推荐",
      "tag": "优惠",
      "link": "/ad/"
    }
  ],
};
