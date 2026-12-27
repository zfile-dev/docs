export const PLATFORMS = [
  { id: 'script', label: '一键脚本', desc: 'Linux 交互安装' },
  { id: 'docker', label: 'Docker', desc: 'Run / Compose' },
  { id: 'linux', label: 'Linux', desc: 'x86_64 / ARM64' },
  { id: 'windows', label: 'Windows', desc: '64 位安装包' },
  { id: 'synology', label: '群晖', desc: 'DSM 套件 / Docker' },
  { id: 'fnos', label: '飞牛', desc: '应用中心 / FnDepot' },
  { id: 'onepanel', label: '1Panel', desc: '应用商店' },
  { id: 'baota', label: '宝塔面板', desc: '应用商店' },
];

export const METHODS = {
  docker: [
    { id: 'run', label: 'docker run', desc: '' },
    { id: 'compose', label: 'docker compose', desc: '' },
  ],
  synology: [
    { id: 'source', label: '套件来源', desc: '在套件中心更新' },
    { id: 'manual', label: '手动上传', desc: '已有 .spk 文件' },
    { id: 'docker', label: 'Docker', desc: '容器管理器' },
  ],
  fnos: [
    { id: 'manual', label: '应用中心', desc: '手动上传 .fpk' },
    { id: 'fndepot', label: 'FnDepot', desc: '添加源，方便更新' },
  ],
  onepanel: [
    { id: 'store', label: '应用商店', desc: '搜索 ZFile' },
  ],
  baota: [
    { id: 'store', label: '应用商店', desc: '在 Docker 中安装' },
  ],
};

export const ARCHS = [
  { id: 'amd64', label: 'amd64', desc: 'Intel / AMD' },
  { id: 'arm64', label: 'arm64', desc: '64 位 ARM' },
];

export const REGISTRIES = [
  { id: 'dockerhub', label: 'Docker Hub', image: 'zhaojun1998/zfile-pro:latest' },
  { id: 'beijing', label: '北京镜像', image: 'swr.cn-north-1.myhuaweicloud.com/zfile-dev/zfile-pro:latest' },
  { id: 'hongkong', label: '香港镜像', image: 'swr.ap-southeast-1.myhuaweicloud.com/zfile-dev/zfile-pro:latest' },
];

export const RELEASE = 'https://c.jun6.net/ZFILE-PRO';
export function selectionFromUrl(url) {
  const hash = url.hash.slice(1);
  const hashParams = new URLSearchParams(hash);
  const get = (key) => url.searchParams.get(key) || hashParams.get(key);
  let platform = get('platform');
  let method = get('method');
  let mode = get('mode') || get('installMode') || 'install';
  if (platform === '1panel') platform = 'onepanel';
  if (/^(dsm|fnos)-/.test(hash)) {
    platform = hash.startsWith('dsm-') ? 'synology' : 'fnos';
    mode = hash.includes('-update-') ? 'update' : 'install';
    if (/^dsm-(manual|download|package-center|upload|finish|update-manual)/.test(hash)) method = 'manual';
    if (/^fnos-.*(fndepot|source)/.test(hash)) method = 'fndepot';
    if (/^fnos-(manual|download|agree|open|update-manual)/.test(hash)) method = 'manual';
    if (/^dsm-(package-source|add-package-source|install-from-source|update-from-source)/.test(hash)) method = 'source';
  }
  if (!PLATFORMS.some((item) => item.id === platform)) platform = PLATFORMS[0].id;
  if (!METHODS[platform]?.some((item) => item.id === method)) method = METHODS[platform]?.[0].id;
  return { platform, mode: mode === 'update' ? 'update' : 'install', method };
}
