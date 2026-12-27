import React, { createContext, useContext } from 'react';
import { Link } from '@rspress/core/theme';
import { METHODS } from './installConfig';

export const MethodContext = createContext(null);

export function Method({ id, children }) {
  const selected = useContext(MethodContext);
  return import.meta.env.SSG_MD || selected === id ? children : null;
}

export function UpdateGuideLink({ platform }) {
  const method = useContext(MethodContext);
  if (import.meta.env.SSG_MD) return null;
  const choice = METHODS[platform].find(item => item.id === method);
  return <Link href={`/install/guide?platform=${platform}&method=${method}&mode=update`}>
    查看{choice.label}的更新步骤
  </Link>;
}

export function Choices({ label, items, value, onChange, icons, anchorIds }) {
  if (import.meta.env.SSG_MD) return null;
  return (
    <div role="group" aria-label={label}
      className={`zf-choices${icons ? ' zf-platforms' : ''}`}
      style={{ '--columns': items.length }}>
      {items.map((item) => (
        <button type="button" key={item.id} id={anchorIds ? item.id : undefined} aria-pressed={value === item.id} onClick={() => onChange(item.id)}>
          {icons && <span aria-hidden="true" className={`zf-icon zf-icon--${item.id}`}>{icons[item.id]}</span>}
          <strong>{item.label}</strong>
          {!icons && item.desc && <small>{item.desc}</small>}
        </button>
      ))}
    </div>
  );
}
