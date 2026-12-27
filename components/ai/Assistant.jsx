import React, { useEffect, useId, useRef, useState } from 'react';
import { routePathToMdPath } from '@rspress/core/runtime';

function Spark() {
  return <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" aria-hidden="true">
    <path d="M10 4c1 6 2.5 8 8 9-5.5 1-7 3-8 9-1-6-2.5-8-8-9 5.5-1 7-3 8-9Z"/>
    <path d="M19 1v7m-3.5-3.5h7" strokeLinecap="round"/>
  </svg>;
}

function Preview({ title, text, onClose }) {
  const dialog = useRef(null);
  const area = useRef(null);
  const [status, setStatus] = useState('');
  useEffect(() => {
    dialog.current.showModal();
  }, []);
  async function copy() {
    try {
      await navigator.clipboard.writeText(area.current.value);
      setStatus('已复制，可粘贴到 AI 助手');
    } catch {
      area.current.focus();
      area.current.select();
      setStatus('已选中，请手动复制');
    }
  }
  return <dialog className="zf-ai-preview rp-not-doc" ref={dialog} aria-label={title}
    onClose={onClose} onClick={event => { if (event.target === dialog.current) dialog.current.close(); }}>
    <div>
      <header><strong>{title}</strong><button type="button" aria-label="关闭预览" onClick={() => dialog.current.close()}>×</button></header>
      <p>可编辑后复制到 AI 助手。请先核对参数并删除敏感信息，本站不会自动发送。</p>
      <textarea ref={area} aria-label="预览内容" spellCheck={false} defaultValue={text} onChange={() => setStatus('')} />
      <footer><span role="status">{status}</span><button type="button" onClick={copy}>复制内容</button></footer>
    </div>
  </dialog>;
}

export function TaskButton({ label, makeText }) {
  const [text, setText] = useState('');
  if (import.meta.env.SSG_MD) return null;
  return <div className="zf-ai-task rp-not-doc">
    <button className="zf-ai-trigger" type="button" aria-haspopup="dialog"
      onClick={() => setText(makeText(location.origin))}><Spark />{label}</button>
    {text && <Preview title={label} text={text} onClose={() => setText('')} />}
  </div>;
}

export function ArticleMenu({ route, title }) {
  const [open, setOpen] = useState(false);
  const [preview, setPreview] = useState(null);
  const [pending, setPending] = useState(false);
  const [status, setStatus] = useState('');
  const root = useRef(null);
  const trigger = useRef(null);
  const id = useId();
  const path = routePathToMdPath(route);
  useEffect(() => {
    if (!open) return;
    function outside(e) { if (!root.current.contains(e.target)) setOpen(false); }
    document.addEventListener('pointerdown', outside);
    return () => document.removeEventListener('pointerdown', outside);
  }, [open]);
  useEffect(() => {
    if (!status) return;
    const timer = setTimeout(() => setStatus(''), 3200);
    return () => clearTimeout(timer);
  }, [status]);

  async function select(action) {
    setOpen(false);
    setStatus('');
    trigger.current.focus();
    const url = location.origin + path;
    let content = url;
    if (action !== 'link') {
      setPending(true);
      try {
        const response = await fetch(path, { credentials: 'omit' });
        if (!response.ok || response.headers.get('content-type')?.includes('text/html')) throw new Error();
        content = await response.text();
        if (!content.trim() || /^\s*<!doctype html/i.test(content)) throw new Error();
      } catch {
        setStatus('无法读取 Markdown，请重试');
        return;
      } finally {
        setPending(false);
      }
    }
    if (action === 'prompt') {
      setPreview({ title: '本文 AI 提示词', text: [
        '请根据 ZFile 官方文档《' + title + '》帮助我完成以下任务。',
        '我的目标（请在这里填写）',
        '请先确认我的部署环境和版本。缺少信息时先提问，不要把示例值当作实际配置。给出适合当前环境的操作和验证方法。涉及停服、覆盖或删除数据时先说明影响并等我确认。不要索要密码、密钥或登录入口。',
        '参考文档 ' + url, content,
      ].join('\n\n') });
      return;
    }
    try {
      await navigator.clipboard.writeText(content);
      setStatus(action === 'link' ? '已复制 Markdown 链接' : '已复制本文 Markdown');
    } catch {
      setPreview({ title: '请手动复制', text: content });
    }
  }
  return <div ref={root} className="zf-ai-menu rp-not-doc"
    onBlur={e => { if (e.relatedTarget && !e.currentTarget.contains(e.relatedTarget)) setOpen(false); }}
    onKeyDown={e => { if (open && e.key === 'Escape') { setOpen(false); trigger.current.focus(); } }}>
    <button type="button" ref={trigger} className="zf-ai-trigger" aria-expanded={open} aria-controls={id}
      onClick={() => { setOpen(!open); setStatus(''); }} disabled={pending}>
      <Spark />{pending ? '读取中…' : 'AI 辅助'}<svg width="13" height="13" viewBox="0 0 16 16" aria-hidden="true"><path d="m3 6 5 5 5-5" stroke="currentColor" fill="none" strokeWidth="1.6"/></svg>
    </button>
    <div id={id} hidden={!open} className="zf-ai-options">
      <button type="button" onClick={() => select('prompt')}>生成本文 AI 提示词</button>
      <button type="button" onClick={() => select('markdown')}>复制本文 Markdown</button>
      <button type="button" onClick={() => select('link')}>复制 Markdown 链接</button>
      <a href="/advanced/mcp">用 MCP 连接 ZFile</a>
      <a href="/llms.txt" target="_blank" rel="noreferrer">查看 AI 文档索引 ↗</a>
    </div>
    <span role="status" className="zf-ai-status">{status}</span>
    {preview && <Preview {...preview} onClose={() => setPreview(null)} />}
  </div>;
}
