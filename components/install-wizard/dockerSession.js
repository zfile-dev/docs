import { defaults } from './commandGenerator.js';

export function dockerSession() {
  return {
    ...defaults,
    folders: defaults.folders.map(folder => ({ ...folder })),
    expanded: false,
  };
}

// 保留旧导出以兼容其他页面，当前实现不会保存任何内容。
export function saveDockerSession() {}
