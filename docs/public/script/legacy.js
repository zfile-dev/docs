const guide = '/install/guide';
const drive = '/example/onedrive#proxy-domain';
const reset = '/question/reset-password';
const hashes = new Map([
  ['#/question?id=reset-pwd', reset],
  ['#/advanced?id=onedrive-cf', drive],
  ['#/advanced?id=only-office', '/advanced/only-office'],
  ['#/advanced?id=google-drive-api', '/advanced/google-drive-api'],
  ['#/example', '/example/'],
  ['#/install', guide],
  ['#/pro', guide],
]);
const pages = new Map([
  // 旧安装链接经 301 跳转时，浏览器会沿用原来的片段。
  ['/install/guide#config', guide],
  ['/advanced#only-office', '/advanced/only-office'],
  ['/advanced#google-drive-api', '/advanced/google-drive-api'],
  ['/advanced#onedrive-cf', drive],
  ['/question#reset-pwd', reset],
  ['/advanced', '/advanced/only-office'],
  ['/question', '/question/start-fail'],
  ['/zfile', '/'],
  ['/config/docker', '/config/docker-folders'],
  ['/config/docker#mounts', '/config/config-path#docker'],
  ['/config/docker#socket', '/config/config-path#docker'],
  ['/config/docker#cache', '/config/config-path#docker'],
  ['/config/docker#existing', '/question/backup'],
]);

const decode = (s) => { try { return decodeURIComponent(s); } catch { return s; } };
export function legacyTarget(location) {
  const path = decode(location.pathname).replace(/\/$/, '').replace(/\.html$/, '');
  const hash = decode(location.hash).replace(/\/$/, '');
  const target = hashes.get(hash) || pages.get(path + hash) || pages.get(path);
  if (!target) return null;
  const to = new URL(target, location.origin);
  to.search = location.search;
  return to.pathname + to.search + to.hash;
}
