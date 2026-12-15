import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, isOwned, isUnread, matchesRule, now, OWNERSHIPS, READING_STATUSES, type Book, type Ownership, type ReadingStatus, type Shelf, type ShelfRule } from '../db'
import { Bar, Cover, Segmented, Sheet, Svg, toast } from '../components/ui'
import { statusLabel } from '../lib/format'
import { useAllSeriesInfo, useBooks } from '../lib/hooks'
import { backfillSeries, mergeSeries, useSeriesProgress } from '../lib/series'
import { seriesCounts } from '../components/SeriesList'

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
  const tab = (params.get('tab') as (typeof TABS)[number]) ?? 'All books'
  const filter = (params.get('filter') as Filter) ?? 'All'
  const shelfId = params.get('shelf') ? Number(params.get('shelf')) : undefined
  const [q, setQ] = useState('')
  const [sort, setSort] = useState<(typeof SORTS)[number]>('Recently added')
  const [creating, setCreating] = useState(false)
  const [authorSort, setAuthorSort] = useState<'A–Z' | 'Most books'>('A–Z')
  const allSeries = useAllSeriesInfo()
  const progress = useSeriesProgress()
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

  const matchesQ = (...xs: (string | undefined)[]) => !ql || xs.some((x) => x?.toLowerCase().includes(ql))
  const seriesInfo = new Map((allSeries ?? []).map((i) => [i.name, i]))
  const series = [...new Set(books.map((b) => b.seriesName).filter(Boolean) as string[])]
    .map((name) => {
      const mine = books.filter((b) => b.seriesName === name)
      const info = seriesInfo.get(name)
      const counts = seriesCounts(mergeSeries(mine, info))
      return { name, author: info?.author ?? mine[0].authors[0], mine: mine.sort((a, b) => (a.seriesPosition ?? 99) - (b.seriesPosition ?? 99)), complete: !!info, ...counts }
    })
    .filter((s) => matchesQ(s.name, s.author))
    .sort((a, b) => sortKey(a.name).localeCompare(sortKey(b.name)))

  const authors = [...new Set(books.flatMap((b) => b.authors))]
    .map((name) => {
      const mine = books.filter((b) => b.authors.includes(name))
      return {
        name,
        mine,
        read: mine.filter((b) => b.status === 'Finished' || b.readCount > 0).length,
        owned: mine.filter(isOwned).length,
        series: new Set(mine.map((b) => b.seriesName).filter(Boolean)).size,
      }
    })
    .filter((a) => matchesQ(a.name))
    .sort((a, b) => (authorSort === 'Most books' ? b.mine.length - a.mine.length : 0) || byLastName(a.name).localeCompare(byLastName(b.name)))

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

      <Segmented label="Library view" options={TABS} value={tab} onChange={(v) => set('tab', v === 'All books' ? undefined : v)} />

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
          {progress.running && (
            <p className="xs muted" role="status">Finding series for your books… {progress.done} of {progress.total}</p>
          )}
          {series.length === 0 && !progress.running && (
            <div className="empty">
              <p className="muted">{ql ? 'No series match.' : 'No series yet. Books are checked online when added, or set one under a book’s Edit details.'}</p>
              {!ql && books.length > 0 && <button className="btn" onClick={() => backfillSeries({ recheck: true })}>Look up series for my books</button>}
            </div>
          )}
          {series.map((s) => (
            <Link key={s.name} to={`/series/${encodeURIComponent(s.name)}`} className="card tight stack" style={{ gap: 10, color: 'var(--ink)' }}>
              <span className="row" style={{ gap: 12, alignItems: 'flex-start' }}>
                <CoverStack books={s.mine} />
                <span className="stack" style={{ gap: 3, flex: 1, minWidth: 0 }}>
                  <span style={{ fontFamily: 'var(--serif)', fontSize: 18 }}>{s.name}</span>
                  <span className="xs muted">{s.author} · {s.mine.length} of {s.total} in your library</span>
                </span>
              </span>
              <span className="grid2 xs" style={{ gap: 12 }}>
                <span className="stack" style={{ gap: 4 }}>Read {s.read} / {s.total}<Bar pct={(s.read / s.total) * 100} /></span>
                <span className="stack" style={{ gap: 4 }}>Owned {s.owned} / {s.total}<Bar tone="wine" pct={(s.owned / s.total) * 100} /></span>
              </span>
            </Link>
          ))}
          {series.length > 0 && !progress.running && (
            <button className="link-btn" style={{ alignSelf: 'center', color: 'var(--muted)' }} onClick={() => backfillSeries({ recheck: true })}>Check again for books missing a series</button>
          )}
        </div>
      )}

      {tab === 'Authors' && (
        <div className="stack">
          <div className="between" style={{ alignItems: 'center' }}>
            <p className="xs muted">{authors.length} author{authors.length === 1 ? '' : 's'}</p>
            <label className="xs muted row" style={{ gap: 6 }}>
              Sort
              <select value={authorSort} onChange={(e) => setAuthorSort(e.target.value as typeof authorSort)} style={{ border: 0, background: 'none', fontWeight: 600, color: 'var(--green)', fontSize: 13 }}>
                <option>A–Z</option>
                <option>Most books</option>
              </select>
            </label>
          </div>
          {authors.length === 0 && <p className="empty muted">{ql ? 'No authors match.' : 'Authors appear here as you add books.'}</p>}
          {authors.map((a) => (
            <Link key={a.name} to={`/author/${encodeURIComponent(a.name)}`} className="card tight row" style={{ gap: 12, color: 'var(--ink)' }}>
              <CoverStack books={a.mine} />
              <span className="stack" style={{ gap: 3, flex: 1, minWidth: 0 }}>
                <span style={{ fontFamily: 'var(--serif)', fontSize: 18 }}>{a.name}</span>
                <span className="xs muted">
                  {a.mine.length} book{a.mine.length === 1 ? '' : 's'} · {a.read} read · {a.owned} owned{a.series ? ` · ${a.series} series` : ''}
                </span>
              </span>
              <span className="muted"><Svg i="chevron" size={20} stroke={2} /></span>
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

const TABS = ['All books', 'Series', 'Authors', 'Shelves'] as const
const sortKey = (s: string) => s.replace(/^(the|a|an)\s+/i, '')
const byLastName = (n: string) => { const p = n.trim().split(/\s+/); return `${p.at(-1)} ${p.slice(0, -1).join(' ')}` }

/** Up to three covers fanned out, for a series or author row. */
function CoverStack({ books }: { books: Book[] }) {
  const shown = books.slice(0, 3)
  return (
    <span style={{ position: 'relative', width: 40 + (shown.length - 1) * 14, height: 60, flexShrink: 0 }} aria-hidden="true">
      {shown.map((b, i) => (
        <span key={b.id} style={{ position: 'absolute', left: i * 14, top: 0, zIndex: 3 - i }}>
          <Cover book={b} width={40} to={false} />
        </span>
      ))}
    </span>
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
