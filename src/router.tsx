import { useEffect, useState, type AnchorHTMLAttributes, type MouseEvent } from 'react';

// The app can be served from a subpath (GitHub Pages serves it at /<repo>/). Routes inside the
// app are always written from "/", and these helpers add or strip the base.
const BASE = import.meta.env.BASE_URL.replace(/\/$/, '');

export function href(to: string) {
  return BASE + to;
}

function currentPath() {
  const p = window.location.pathname;
  return (BASE && p.startsWith(BASE) ? p.slice(BASE.length) : p) || '/';
}

export function navigate(to: string) {
  if (to === currentPath()) return;
  window.history.pushState({}, '', href(to));
  window.dispatchEvent(new PopStateEvent('popstate'));
  window.scrollTo(0, 0);
}

export function usePath() {
  const [path, setPath] = useState(currentPath);
  useEffect(() => {
    const on = () => setPath(currentPath());
    window.addEventListener('popstate', on);
    return () => window.removeEventListener('popstate', on);
  }, []);
  return path;
}

export function Link({ to, ...rest }: AnchorHTMLAttributes<HTMLAnchorElement> & { to: string }) {
  return (
    <a
      href={href(to)}
      {...rest}
      onClick={(e: MouseEvent<HTMLAnchorElement>) => {
        rest.onClick?.(e);
        if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
        e.preventDefault();
        navigate(to);
      }}
    />
  );
}
