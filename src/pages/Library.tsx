import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, isOwned, isUnread, matchesRule, now, OWNERSHIPS, READING_STATUSES, type Book, type Ownership, type ReadingStatus, type Shelf, type ShelfRule } from '../db'
import { Bar, Cover, Segmented, Sheet, Svg, toast } from '../components/ui'
import { statusLabel } from '../lib/format'
import { useBooks } from '../lib/hooks'

const FILTERS = ['All', 'Unread', 'Reading', 'Finished', 'Wishlist', 'Not owned'] as const
type Filter = (typeof FILTERS)[number]
const SORTS = ['Recently added', 'Title', 'Author', 'Rating'] as const

function applyFilter(b: Book, f: Filter) {
  switch (f) {
    case 'Unread': return isOwned(b) && isUnread(b)
    case 'Reading': return b.status === 'Reading'
    case 'Finished': return b.status === 'Finished'
    case 'Wishlist': return b.ownership === 'Wishlist'
    case 'Not owned': return !isOwned(b)
    default: return true
  }
}

export default function Library() {
  const books = useBooks()
  const shelves = useLiveQuery(() => db.shelves.toArray(), [])
  const [params, setParams] = useSearchParams()
  const tab = (params.get('tab') as 'All books' | 'Series' | 'Shelves') ?? 'All books'
  const filter = (params.get('filter') as Filter) ?? 'All'
  const shelfId = params.get('shelf') ? Number(params.get('shelf')) : undefined
  const [q, setQ] = useState('')
  const [sort, setSort] = useState<(typeof SORTS)[number]>('Recently added')
  const [creating, setCreating] = useState(false)
  const set = (k: string, v?: string) => {
    const p = new URLSearchParams(params)
    if (v) p.set(k, v)
    else p.delete(k)
    setParams(p, { replace: true })
  }
  if (!books || !shelves) return null

  const owned = books.filter(isOwned)
  const read = books.filter((b) => b.status === 'Finished' || b.readCount > 0)
  const unread = owned.filter(isUnread)
  const shelf = shelves.find((s) => s.id === shelfId)
  const ql = q.trim().toLowerCase()
  const list = books
    .filter((b) => applyFilter(b, filter))
    .filter((b) => !shelf || (shelf.kind === 'smart' ? matchesRule(b, shelf.rule ?? {}) : shelf.bookIds.includes(b.id!)))
    .filter((b) => !ql || [b.title, ...b.authors, b.seriesName ?? '', b.isbn ?? ''].some((s) => s.toLowerCase().includes(ql)))
    .sort((a, b) =>
      sort === 'Title' ? a.title.localeCompare(b.title)
        : sort === 'Author' ? (a.authors[0] ?? '').split(' ').pop()!.localeCompare((b.authors[0] ?? '').split(' ').pop()!)
        : sort === 'Rating' ? (b.rating ?? 0) - (a.rating ?? 0)
        : b.addedAt.localeCompare(a.addedAt),
    )

  const series = [...new Set(books.map((b) => b.seriesName).filter(Boolean) as string[])].map((name) => {
    const s = books.filter((b) => b.seriesName === name)
    const known = Math.max(s.length, ...s.map((b) => Math.floor(b.seriesPosition ?? 0)))
    return { name, author: s[0].authors[0], known, read: s.filter((b) => b.status === 'Finished' || b.readCount > 0).length, owned: s.filter(isOwned).length }
  })

  return (
    <main className="page" style={{ gap: 20 }}>
      <header className="between" style={{ alignItems: 'center' }}>
        <h1 className="h1">My Library</h1>
        <Link to="/add" className="icon-btn" aria-label="Add a book"><Svg i="plus" size={20} stroke={2} /></Link>
      </header>

      <label className="field">
        <Svg i="search" size={18} stroke={2} />
        <span className="sr">Search your library</span>
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Title, author, series, ISBN" type="search" />
      </label>

      <div className="grid3">
        <button className="stat" style={{ textAlign: 'left' }} onClick={() => set('filter', 'All')}><b>{owned.length}</b><span>Owned</span></button>
        <button className="stat" style={{ textAlign: 'left' }} onClick={() => set('filter', 'Finished')}><b>{read.length}</b><span>Read</span></button>
        <button className="stat" style={{ textAlign: 'left' }} onClick={() => set('filter', 'Unread')}><b style={{ color: 'var(--wine)' }}>{unread.length}</b><span>Owned, unread</span></button>
      </div>

      <Segmented label="Library view" options={['All books', 'Series', 'Shelves'] as const} value={tab} onChange={(v) => set('tab', v === 'All books' ? undefined : v)} />

      {tab === 'All books' && (
        <div className="stack" style={{ gap: 16 }}>
          {shelf && (
            <div className="card tight between" style={{ alignItems: 'center' }}>
              <span className="small">Shelf: <b>{shelf.name}</b></span>
              <button className="link-btn" onClick={() => set('shelf')}>Clear</button>
            </div>
          )}
          <div className="hscroll" style={{ gap: 8, paddingBottom: 0 }}>
            {FILTERS.map((f) => (
              <button key={f} className="pill" aria-pressed={filter === f} onClick={() => set('filter', f === 'All' ? undefined : f)}>{f}</button>
            ))}
          </div>
          <div className="between" style={{ alignItems: 'center' }}>
            <p className="xs muted">{list.length} book{list.length === 1 ? '' : 's'}</p>
            <label className="xs muted row" style={{ gap: 6 }}>
              Sort
              <select value={sort} onChange={(e) => setSort(e.target.value as typeof sort)} style={{ border: 0, background: 'none', fontWeight: 600, color: 'var(--green)', fontSize: 13 }}>
                {SORTS.map((s) => <option key={s}>{s}</option>)}
              </select>
            </label>
          </div>
          {list.length === 0 ? (
            <div className="empty">
              <p className="muted">{books.length ? 'No books match.' : 'Your library is empty.'}</p>
              {!books.length && <Link to="/add" className="btn primary">Add a book</Link>}
            </div>
          ) : (
            <div className="cover-grid">
              {list.map((b) => (
                <Link key={b.id} to={`/book/${b.id}`} className="stack" style={{ gap: 6, color: 'var(--ink)', minWidth: 0 }}>
                  <CoverFill book={b} />
                  <span style={{ fontSize: 11, fontWeight: 600, color: b.status === 'Finished' ? 'var(--green)' : b.status === 'Reading' ? 'var(--wine)' : 'var(--muted)' }}>{statusLabel(b)}</span>
                  <span className="muted" style={{ fontSize: 11, marginTop: -4 }}>{b.ownership}</span>
                </Link>
              ))}
            </div>
          )}
        </div>
      )}

      {tab === 'Series' && (
        <div className="stack">
          {series.length === 0 && <p className="empty muted">Set a series on any book page and it will appear here.</p>}
          {series.map((s) => (
            <Link key={s.name} to={`/series/${encodeURIComponent(s.name)}`} className="card tight stack" style={{ gap: 8, color: 'var(--ink)' }}>
              <span style={{ fontFamily: 'var(--serif)', fontSize: 18 }}>{s.name}</span>
              <span className="xs muted">{s.author}</span>
              <span className="grid2 xs" style={{ gap: 12 }}>
                <span className="stack" style={{ gap: 4 }}>Read {s.read} / {s.known}<Bar pct={(s.read / s.known) * 100} /></span>
                <span className="stack" style={{ gap: 4 }}>Owned {s.owned} / {s.known}<Bar tone="wine" pct={(s.owned / s.known) * 100} /></span>
              </span>
            </Link>
          ))}
        </div>
      )}

      {tab === 'Shelves' && (
        <div className="stack">
          {shelves.map((s) => {
            const count = s.kind === 'smart' ? books.filter((b) => matchesRule(b, s.rule ?? {})).length : s.bookIds.length
            return (
              <div key={s.id} className="card tight row" style={{ gap: 12 }}>
                <button onClick={() => setParams({ shelf: String(s.id) })} className="row" style={{ flex: 1, border: 0, background: 'none', padding: 0, textAlign: 'left', gap: 12, minHeight: 44 }}>
                  <span className="stack" style={{ gap: 3, flex: 1 }}>
                    <span style={{ fontFamily: 'var(--serif)', fontSize: 17 }}>{s.name}</span>
                    <span className="xs muted">{s.kind === 'smart' ? describeRule(s.rule ?? {}) : 'Your own shelf'}</span>
                  </span>
                  <span className={`tag ${s.kind === 'smart' ? 'green' : ''}`}>{s.kind === 'smart' ? 'Smart' : 'Shelf'}</span>
                  <span style={{ fontFamily: 'var(--serif)', fontSize: 18, minWidth: 24, textAlign: 'right' }}>{count}</span>
                </button>
                <button className="icon-btn plain" style={{ width: 36, height: 36 }} aria-label={`Delete ${s.name}`} onClick={() => { if (confirm(`Delete the shelf "${s.name}"? Books stay in your library.`)) db.shelves.delete(s.id!) }}>
                  <Svg i="trash" size={16} stroke={2} />
                </button>
              </div>
            )
          })}
          <button className="btn block" style={{ borderStyle: 'dashed' }} onClick={() => setCreating(true)}>New shelf or smart shelf</button>
        </div>
      )}
      {creating && <NewShelf onClose={() => setCreating(false)} />}
    </main>
  )
}

const CoverFill = ({ book }: { book: Book }) => <Cover book={book} width="fill" to={false} />

export function describeRule(r: ShelfRule) {
  const parts: string[] = []
  if (r.ownerships?.length) parts.push(r.ownerships.join(' or '))
  if (r.statuses?.length) parts.push(r.statuses.join(' or ').toLowerCase())
  if (r.subject) parts.push(r.subject)
  if (r.maxPages) parts.push(`under ${r.maxPages} pages`)
  if (r.minRating) parts.push(`rated ${r.minRating}★ or more`)
  return parts.join(' · ') || 'Every book'
}

function NewShelf({ onClose }: { onClose: () => void }) {
  const [name, setName] = useState('')
  const [kind, setKind] = useState<'Shelf' | 'Smart shelf'>('Smart shelf')
  const [statuses, setStatuses] = useState<ReadingStatus[]>([])
  const [ownerships, setOwnerships] = useState<Ownership[]>([])
  const [maxPages, setMaxPages] = useState('')
  const [minRating, setMinRating] = useState('')
  const [subject, setSubject] = useState('')
  const toggle = <T,>(list: T[], v: T) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v])
  const save = async () => {
    const shelf: Shelf = {
      name: name.trim(),
      kind: kind === 'Smart shelf' ? 'smart' : 'manual',
      rule: kind === 'Smart shelf' ? { statuses, ownerships, maxPages: Number(maxPages) || undefined, minRating: Number(minRating) || undefined, subject: subject.trim() || undefined } : undefined,
      bookIds: [],
      createdAt: now(),
    }
    await db.shelves.add(shelf)
    toast(`Created "${shelf.name}"`)
    onClose()
  }
  return (
    <Sheet onClose={onClose} label="New shelf">
      <h2 className="h2" style={{ fontSize: 24 }}>New shelf</h2>
      <label className="form-label">Name<input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Holiday reads" autoFocus /></label>
      <Segmented label="Shelf type" options={['Smart shelf', 'Shelf'] as const} value={kind} onChange={setKind} />
      {kind === 'Shelf' ? (
        <p className="small muted">Add books to it from any book page.</p>
      ) : (
        <>
          <p className="small muted">Books join automatically when they match every rule you set.</p>
          <div className="stack" style={{ gap: 6 }}>
            <p className="label">Reading status</p>
            <div className="pills">{READING_STATUSES.map((s) => <button key={s} className="pill" aria-pressed={statuses.includes(s)} onClick={() => setStatuses(toggle(statuses, s))}>{s}</button>)}</div>
          </div>
          <div className="stack" style={{ gap: 6 }}>
            <p className="label">Ownership</p>
            <div className="pills">{OWNERSHIPS.map((s) => <button key={s} className="pill wine" aria-pressed={ownerships.includes(s)} onClick={() => setOwnerships(toggle(ownerships, s))}>{s}</button>)}</div>
          </div>
          <div className="grid2">
            <label className="form-label">Max pages<input className="input" inputMode="numeric" value={maxPages} onChange={(e) => setMaxPages(e.target.value)} placeholder="400" /></label>
            <label className="form-label">Min rating<input className="input" inputMode="decimal" value={minRating} onChange={(e) => setMinRating(e.target.value)} placeholder="4" /></label>
          </div>
          <label className="form-label">Genre or subject contains<input className="input" value={subject} onChange={(e) => setSubject(e.target.value)} placeholder="Fantasy" /></label>
        </>
      )}
      <button className="btn primary block" disabled={!name.trim()} onClick={save}>Create shelf</button>
    </Sheet>
  )
}
