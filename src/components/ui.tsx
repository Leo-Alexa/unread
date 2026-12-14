import { useEffect, useState, type ReactNode } from 'react'
import { Link, NavLink, useNavigate } from 'react-router-dom'
import type { Book } from '../db'
import { coverColor, surname } from '../lib/format'

export const Icon = {
  home: <path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z" />,
  library: <path d="M4 4h4v16H4zM10 4h4v16h-4zM15.5 5.2l3.4-.9 3.6 14.7-3.4.9z" />,
  discover: <><circle cx="12" cy="12" r="9" /><path d="m15.5 8.5-2 5-5 2 2-5z" /></>,
  reading: <path d="M12 6.5C10 5 7 4.5 3 5v13c4-.5 7 0 9 1.5 2-1.5 5-2 9-1.5V5c-4-.5-7 0-9 1.5zM12 6.5v13" />,
  profile: <><circle cx="12" cy="8" r="4" /><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6" /></>,
  plus: <path d="M12 5v14M5 12h14" />,
  search: <><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></>,
  scan: <path d="M4 8V5a1 1 0 0 1 1-1h3M16 4h3a1 1 0 0 1 1 1v3M20 16v3a1 1 0 0 1-1 1h-3M8 20H5a1 1 0 0 1-1-1v-3M8 9v6M11 9v6M14 9v6M17 9v6" />,
  back: <path d="m15 6-6 6 6 6" />,
  chevron: <path d="m9 6 6 6-6 6" />,
  close: <path d="M6 6l12 12M18 6 6 18" />,
  check: <path d="m5 12 5 5 9-10" />,
  trash: <path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13" />,
}

export function Svg({ i, size = 24, stroke = 1.8 }: { i: keyof typeof Icon; size?: number; stroke?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={stroke} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {Icon[i]}
    </svg>
  )
}

export function TabBar() {
  const tabs = [
    ['/', 'Home', 'home'],
    ['/library', 'Library', 'library'],
    ['/discover', 'Discover', 'discover'],
    ['/reading', 'Reading', 'reading'],
    ['/profile', 'Profile', 'profile'],
  ] as const
  return (
    <div className="tabbar">
      <nav aria-label="Main">
        {tabs.map(([to, label, icon]) => (
          <NavLink key={to} to={to} end={to === '/'} className={({ isActive }) => (isActive ? 'active' : '')}>
            <Svg i={icon} />
            {label}
          </NavLink>
        ))}
      </nav>
    </div>
  )
}

export function Cover({ book, width: w = 96, to }: { book: Pick<Book, 'title' | 'authors' | 'coverUrl' | 'id'>; width?: number | 'fill'; to?: string | false }) {
  const [failed, setFailed] = useState(false)
  const width = w === 'fill' ? 110 : w
  const pad = Math.max(5, Math.round(width / 10))
  const inner =
    book.coverUrl && !failed ? (
      <img src={book.coverUrl} alt="" loading="lazy" onError={() => setFailed(true)} />
    ) : (
      <>
        <span className="t" style={{ fontSize: Math.max(9, Math.round(width / 7)) }}>{book.title}</span>
        {width >= 64 && <span className="a">{surname(book)}</span>}
      </>
    )
  const style = {
    ...(w === 'fill' ? { width: '100%', aspectRatio: '2 / 3' } : { width, height: Math.round(width * 1.5) }),
    background: coverColor(book.title),
    padding: book.coverUrl && !failed ? 0 : `${pad}px ${pad - 1}px`,
  }
  const href = to === false ? undefined : (to ?? (book.id ? `/book/${book.id}` : undefined))
  return href ? (
    <Link to={href} className="cover" style={style} aria-label={book.title}>{inner}</Link>
  ) : (
    <div className="cover" style={style} aria-hidden="true">{inner}</div>
  )
}

export function Stars({ value, onChange, size = 40 }: { value?: number; onChange?: (v: number | undefined) => void; size?: number }) {
  const v = value ?? 0
  const path = 'M12 2.8l2.8 5.8 6.3.9-4.6 4.4 1.1 6.3L12 17.2l-5.6 3 1.1-6.3-4.6-4.4 6.3-.9z'
  return (
    <div className="row" style={{ gap: 4 }} role={onChange ? 'group' : 'img'} aria-label={onChange ? 'Your rating' : `${v} out of 5 stars`}>
      {[1, 2, 3, 4, 5].map((i) => {
        const fill = Math.max(0, Math.min(1, v - (i - 1)))
        const star = (
          <span style={{ position: 'relative', width: size, height: size, display: 'block' }}>
            <svg width={size} height={size} viewBox="0 0 24 24" style={{ position: 'absolute', inset: 0 }} aria-hidden="true"><path d={path} fill="var(--line)" /></svg>
            <span style={{ position: 'absolute', inset: 0, width: size * fill, overflow: 'hidden' }}>
              <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true"><path d={path} fill="var(--gold)" /></svg>
            </span>
          </span>
        )
        return onChange ? (
          <button
            key={i}
            aria-label={`${i} star${i > 1 ? 's' : ''}`}
            style={{ border: 0, background: 'none', padding: 2, minWidth: 44, minHeight: 44, display: 'flex', alignItems: 'center', justifyContent: 'center' }}
            onClick={() => {
              navigator.vibrate?.(8)
              onChange(v === i ? i - 0.5 : v === i - 0.5 ? undefined : i)
            }}
          >
            {star}
          </button>
        ) : (
          <span key={i}>{star}</span>
        )
      })}
    </div>
  )
}

export function Pills<T extends string>({ options, value, onChange, tone, label }: { options: readonly T[]; value: T | undefined; onChange: (v: T) => void; tone?: 'wine'; label?: string }) {
  return (
    <div className="pills" role="group" aria-label={label}>
      {options.map((o) => (
        <button key={o} className={`pill ${tone ?? ''}`} aria-pressed={value === o} onClick={() => onChange(o)}>
          {o}
        </button>
      ))}
    </div>
  )
}

export function Segmented<T extends string>({ options, value, onChange, label }: { options: readonly T[]; value: T; onChange: (v: T) => void; label: string }) {
  return (
    <div className="seg" role="tablist" aria-label={label}>
      {options.map((o) => (
        <button key={o} role="tab" aria-selected={value === o} onClick={() => onChange(o)}>
          {o}
        </button>
      ))}
    </div>
  )
}

export function Bar({ pct, tone }: { pct: number; tone?: 'wine' }) {
  return (
    <div className={`bar ${tone ?? ''}`} role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
      <i style={{ width: `${pct}%` }} />
    </div>
  )
}

export function BackButton({ label = 'Back' }: { label?: string }) {
  const nav = useNavigate()
  return (
    <button className="back" onClick={() => (history.length > 1 ? nav(-1) : nav('/library'))}>
      <Svg i="back" size={22} stroke={2} />
      {label}
    </button>
  )
}

export function Sheet({ onClose, children, label }: { onClose: () => void; children: ReactNode; label: string }) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', k)
    document.body.style.overflow = 'hidden'
    return () => {
      window.removeEventListener('keydown', k)
      document.body.style.overflow = ''
    }
  }, [onClose])
  return (
    <div className="overlay" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="sheet-panel" role="dialog" aria-modal="true" aria-label={label}>
        <div className="grabber" />
        {children}
      </div>
    </div>
  )
}

let toastSetter: ((s: string | null) => void) | null = null
export function toast(msg: string) {
  toastSetter?.(msg)
}
export function Toaster() {
  const [msg, setMsg] = useState<string | null>(null)
  useEffect(() => {
    toastSetter = setMsg
    return () => { toastSetter = null }
  }, [])
  useEffect(() => {
    if (!msg) return
    const t = setTimeout(() => setMsg(null), 2600)
    return () => clearTimeout(t)
  }, [msg])
  return msg ? <div className="toast" role="status">{msg}</div> : null
}

export function BookRow({ book, meta, tag, highlight }: { book: Book; meta: ReactNode; tag?: ReactNode; highlight?: boolean }) {
  return (
    <Link
      to={`/book/${book.id}`}
      className="card tight row"
      style={{ gap: 14, color: 'var(--ink)', ...(highlight ? { background: 'var(--green-soft)', borderColor: 'var(--green)' } : {}) }}
    >
      <Cover book={book} width={48} to={false} />
      <span className="stack" style={{ gap: 3, flex: 1, minWidth: 0 }}>
        {tag}
        <span style={{ fontFamily: 'var(--serif)', fontSize: 18 }}>{book.title}</span>
        <span className="xs muted">{meta}</span>
      </span>
      <span className="muted"><Svg i="chevron" size={20} stroke={2} /></span>
    </Link>
  )
}
