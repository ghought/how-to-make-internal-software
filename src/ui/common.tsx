import { marked } from 'marked';
import { useEffect, useId, useRef, type ReactNode } from 'react';
import type { OrderStatus } from '../engine/types';

marked.setOptions({ gfm: true, breaks: false });

/** Renders authored Markdown (lesson content and fixtures only, never model output). */
export function Markdown({ text, className }: { text: string; className?: string }) {
  const html = marked.parse(text, { async: false }) as string;
  return <div className={`md ${className ?? ''}`} dangerouslySetInnerHTML={{ __html: html }} />;
}

type IconName =
  | 'play'
  | 'check'
  | 'x'
  | 'flag'
  | 'pause'
  | 'truck'
  | 'dot'
  | 'mail'
  | 'doc'
  | 'undo'
  | 'chat'
  | 'build'
  | 'book'
  | 'map'
  | 'alert'
  | 'arrow'
  | 'clip'
  | 'slack'
  | 'table'
  | 'eye'
  | 'retry'
  | 'download'
  | 'close'
  | 'sparkle'
  | 'user';

const PATHS: Record<IconName, string> = {
  play: 'M7 5l11 7-11 7z',
  check: 'M5 12.5l4.5 4.5L19 7.5',
  x: 'M6 6l12 12M18 6L6 18',
  flag: 'M6 21V4m0 1h11l-2.5 4L17 13H6',
  pause: 'M8 5v14M16 5v14',
  truck: 'M3 6h11v9H3zM14 10h4l3 3v2h-7M7 18.5a1.5 1.5 0 100-3 1.5 1.5 0 000 3zM17 18.5a1.5 1.5 0 100-3 1.5 1.5 0 000 3z',
  dot: 'M12 9a3 3 0 100 6 3 3 0 000-6z',
  mail: 'M3 6h18v12H3zM3 7l9 6 9-6',
  doc: 'M6 3h8l4 4v14H6zM14 3v4h4M9 12h6M9 16h6',
  undo: 'M9 14L4 9l5-5M4 9h10a6 6 0 010 12h-3',
  chat: 'M4 5h16v11H9l-5 4z',
  build: 'M14 6l4 4M4 20l3-1 11-11-2-2L5 17z',
  book: 'M4 5a2 2 0 012-2h13v16H6a2 2 0 00-2 2zM4 19V5',
  map: 'M9 4l-6 2v14l6-2 6 2 6-2V4l-6 2zM9 4v14M15 6v14',
  alert: 'M12 4l9 16H3zM12 10v4M12 17v.5',
  arrow: 'M5 12h14M13 6l6 6-6 6',
  clip: 'M16 7l-7.5 7.5a2 2 0 002.8 2.8L19 9.6a4 4 0 00-5.6-5.6L5.6 11.8a6 6 0 008.5 8.5L20 14.4',
  slack: 'M9 3v18M15 3v18M3 9h18M3 15h18',
  table: 'M3 5h18v14H3zM3 10h18M3 15h18M9 5v14',
  eye: 'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zM12 9a3 3 0 100 6 3 3 0 000-6z',
  retry: 'M4 12a8 8 0 0114-5.3L20 9M20 4v5h-5M20 12a8 8 0 01-14 5.3L4 15M4 20v-5h5',
  download: 'M12 4v11M7 10l5 5 5-5M5 20h14',
  close: 'M6 6l12 12M18 6L6 18',
  sparkle: 'M12 3l2 6 6 2-6 2-2 6-2-6-6-2 6-2z',
  user: 'M12 12a4 4 0 100-8 4 4 0 000 8zM4 21a8 8 0 0116 0',
};

export function Icon({ name, size = 16, label }: { name: IconName; size?: number; label?: string }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden={label ? undefined : true}
      role={label ? 'img' : undefined}
      aria-label={label}
      className="icon"
    >
      <path d={PATHS[name]} fill={name === 'play' || name === 'dot' ? 'currentColor' : 'none'} />
    </svg>
  );
}

const STATUS: Record<OrderStatus, { label: string; icon: IconName; cls: string }> = {
  active: { label: 'Active', icon: 'check', cls: 'ok' },
  needs_review: { label: 'Needs review', icon: 'flag', cls: 'warn' },
  on_hold: { label: 'On hold', icon: 'pause', cls: 'hold' },
  shipped: { label: 'Shipped', icon: 'truck', cls: 'muted' },
  rejected: { label: 'Rejected', icon: 'x', cls: 'bad' },
};

export function StatusBadge({ status }: { status: OrderStatus }) {
  const s = STATUS[status];
  return (
    <span className={`badge ${s.cls}`}>
      <Icon name={s.icon} size={12} />
      {s.label}
    </span>
  );
}

export function Pill({ tone = 'muted', icon, children }: { tone?: 'ok' | 'warn' | 'bad' | 'muted' | 'hold' | 'accent'; icon?: IconName; children: ReactNode }) {
  return (
    <span className={`badge ${tone}`}>
      {icon && <Icon name={icon} size={12} />}
      {children}
    </span>
  );
}

export function Modal({ title, onClose, children, wide }: { title: string; onClose: () => void; children: ReactNode; wide?: boolean }) {
  const id = useId();
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null;
    ref.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'Tab' && ref.current) {
        const f = ref.current.querySelectorAll<HTMLElement>('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])');
        if (!f.length) return;
        const first = f[0];
        const last = f[f.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    document.addEventListener('keydown', onKey);
    document.body.classList.add('modal-open');
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.classList.remove('modal-open');
      prev?.focus?.();
    };
  }, [onClose]);
  return (
    <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={`modal ${wide ? 'wide' : ''}`} role="dialog" aria-modal="true" aria-labelledby={id} ref={ref} tabIndex={-1}>
        <div className="modal-head">
          <h2 id={id}>{title}</h2>
          <button className="icon-btn" onClick={onClose} aria-label="Close">
            <Icon name="close" />
          </button>
        </div>
        <div className="modal-body">{children}</div>
      </div>
    </div>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return <div className="empty">{children}</div>;
}

export function initials(name: string) {
  return name
    .split(' ')
    .map((p) => p[0])
    .join('')
    .slice(0, 2);
}
