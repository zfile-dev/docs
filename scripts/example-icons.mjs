import { storageIcon } from '../components/storageIcons.js';

// 标题锚点仍由原始 Markdown 文本生成。只为存储源子页面添加装饰图标。
export function exampleIcons() {
  return (tree, file) => {
    const slug = file.path?.replaceAll('\\', '/').match(/\/example\/([^/]+)\.mdx?$/)?.[1];
    if (!slug || slug === 'index') return;
    const heading = tree.children.find(node => node.tagName === 'h1');
    heading?.children.unshift({
      type: 'element', tagName: 'img', children: [],
      properties: { className: ['zf-storage-icon'], src: storageIcon(slug), alt: '' },
    });
  };
}
