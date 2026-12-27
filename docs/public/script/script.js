import { legacyTarget } from './legacy.js';

// URL 片段不会发送到 Nginx，含旧锚点的入口由浏览器跳转。
(() => {
  // Rspress 的运行时语法高亮依赖 Response.bytes，兼容旧版 Chromium 和 WebView。
  if (typeof Response !== 'undefined' && !Response.prototype.bytes) {
    Response.prototype.bytes = async function () { return new Uint8Array(await this.arrayBuffer()); };
  }

  function redirect() {
    const target = legacyTarget(location);
    if (target) location.replace(target);
    return Boolean(target);
  }
  if (redirect()) return;
  window.addEventListener('hashchange', redirect);
  if (location.hostname === 'docs.zfile.vip') {
    window._hmt = window._hmt || [];
    const hm = document.createElement('script');
    hm.src = 'https://hm.baidu.com/hm.js?e73e6c1d4f6b625ef90d78262c28cbb1';
    document.head.appendChild(hm);
  }
})();
