// 优先使用服务商图标，只有 S3 通用协议页面使用 S3 图标。
const types = {
  oss: 'aliyun', cos: 'tencent', obs: 'huawei', dogecloud: 'doge-cloud', rains3: 'rain-cloud',
  baidu: 'baidu-netdisk', '115': 'open115',
  r2: 'cloudflare', b2: 'backblaze',
};

export function storageIcon(slug) {
  return `/img/storage/storage-${types[slug] || slug}.svg`;
}
