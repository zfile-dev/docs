import React, { useRef, useState } from 'react';

// 向导切换方式后会换掉整组图片。预览跟随图片挂载，避免只在页面初次加载时绑定。
export default function Shot({ src, alt, caption, width }) {
  const dialog = useRef(null);
  const [open, setOpen] = useState(false);
  const description = alt || caption || '教程截图';
  if (import.meta.env.SSG_MD) return <p><img src={src} alt={description} /></p>;
  const nas = /\/nas-(fnos|dsm)\//.test(src);
  return (
    <figure className="zf-shot" style={width ? { maxWidth: width } : undefined}>
      <button type="button" className="zf-shot-open" aria-label={'放大查看' + description}
        onClick={() => { setOpen(true); dialog.current.showModal(); }}>
        <img src={src} width={nas ? 1280 : undefined} height={nas ? 800 : undefined}
          alt={description} loading="lazy" decoding="async" />
      </button>
      {caption && <figcaption>{caption}</figcaption>}
      <dialog ref={dialog} className="zf-shot-dialog" aria-label={description} onClose={() => setOpen(false)}
        onClick={(event) => { if (event.target === dialog.current) dialog.current.close(); }}>
        <header>
          <a href={src} target="_blank" rel="noreferrer">打开原图 ↗</a>
          <button type="button" onClick={() => dialog.current.close()}>关闭</button>
        </header>
        {open && <img src={src} alt={description} />}
      </dialog>
    </figure>
  );
}
