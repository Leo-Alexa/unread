import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { db, isOwned, isUnread, MOODS, now, type Book, type Mood } from '../db'
import { Cover, Pills, Svg, toast } from '../components/ui'
import { authorLine, ownedFor } from '../lib/format'
import { useBooks, useSessions } from '../lib/hooks'
import { booksForSubject, resultToBook, type SearchResult } from '../lib/openlibrary'
import { chooseNext, nextInSeries, readingPace, type Length, type SeriesPref, type Where } from '../lib/recommend'

export default function Discover() {
  const books = useBooks()
  const sessions = useSessions()
  const nav = useNavigate()
  const [q, setQ] = useState('')
  const [where, setWhere] = useState<Where>('Books I own')
  const [mood, setMood] = useState<Mood | 'Any'>('Any')
  const [length, setLength] = useState<Length>('Any')
  const [series, setSeries] = useState<SeriesPref>('Either')
  const [shown, setShown] = useState(false)
  const [skip, setSkip] = useState(0)

  const pace = readingPace(sessions ?? [])
  const picks = useMemo(() => (books ? chooseNext(books, { where, mood, length, series }, pace) : []), [books, where, mood, length, series, pace])
  if (!books) return null
  const pick = picks.length ? picks[skip % picks.length] : undefined
  const change = <T,>(f: (v: T) => void) => (v: T) => { f(v); setSkip(0) }

  const rows: { kind: string; book: Book; why: string }[] = []
  const nextS = nextInSeries(books)[0]
  if (nextS) rows.push({ kind: 'Continue a series', book: nextS, why: `${nextS.seriesName} · Book ${nextS.seriesPosition}` })
  const oldest = books.filter((b) => isOwned(b) && isUnread(b)).sort((a, b) => a.addedAt.localeCompare(b.addedAt))[0]
  if (oldest && oldest.id !== nextS?.id) rows.push({ kind: 'Rediscover your library', book: oldest, why: `On your shelf for ${ownedFor(oldest.addedAt).toLowerCase()}` })
  const quick = books.filter((b) => isOwned(b) && isUnread(b) && b.pages && b.pages < 300).sort((a, b) => a.pages! - b.pages!)[0]
  if (quick && !rows.some((r) => r.book.id === quick.id)) rows.push({ kind: 'Quick read', book: quick, why: `${quick.pages} pages · about ${Math.round(quick.pages! / pace)}h` })
  const missing = books.find((b) => b.seriesName && !isOwned(b) && books.some((o) => o.seriesName === b.seriesName && isOwned(o)))
  if (missing) rows.push({ kind: 'Complete your collection', book: missing, why: `The ${missing.seriesName} book you don't own` })
  const reread = books.filter((b) => b.status === 'Finished' && (b.rating ?? 0) >= 4.5 && b.finishedAt && b.finishedAt < new Date(Date.now() - 365 * 86400000).toISOString())[0]
  if (reread) rows.push({ kind: 'Worth rereading', book: reread, why: `You rated it ${reread.rating}★` })

  return (
    <main className="page" style={{ gap: 20 }}>
      <h1 className="h1">Discover</h1>
      <form className="row" style={{ gap: 8 }} onSubmit={(e) => { e.preventDefault(); if (q.trim()) nav(`/add?q=${encodeURIComponent(q.trim())}`) }}>
        <label className="field" style={{ flex: 1 }}>
          <Svg i="search" size={18} stroke={2} />
          <span className="sr">Search books, authors, series or ISBN</span>
          <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Books, authors, ISBN" enterKeyHint="search" />
        </label>
        <Link to="/add?mode=Scan" className="icon-btn" style={{ borderRadius: 12 }} aria-label="Scan a barcode"><Svg i="scan" size={22} /></Link>
      </form>

      <section className="card stack" style={{ gap: 16, padding: 18 }}>
        <div>
          <h2 style={{ fontSize: 24 }}>Find your next read</h2>
          <p className="small muted" style={{ marginTop: 4 }}>What are you in the mood for today?</p>
        </div>
        <div className="stack" style={{ gap: 8 }}><p className="label">Where should we look?</p><Pills options={['Books I own', 'My wishlist'] as const} value={where} onChange={change(setWhere)} /></div>
        <div className="stack" style={{ gap: 8 }}><p className="label">Mood</p><Pills options={['Any', ...MOODS] as const} value={mood} onChange={change(setMood)} /></div>
        <div className="stack" style={{ gap: 8 }}><p className="label">Length</p><Pills options={['Any', 'Short', 'Medium', 'Long'] as const} value={length} onChange={change(setLength)} /></div>
        <div className="stack" style={{ gap: 8 }}><p className="label">Series</p><Pills options={['Standalone', 'Either', 'Series'] as const} value={series} onChange={change(setSeries)} /></div>
        {!shown ? (
          <button className="btn wine block" onClick={() => setShown(true)}>Find my next book</button>
        ) : !pick ? (
          <p className="small muted" style={{ borderTop: '1px solid var(--line)', paddingTop: 16 }}>
            {where === 'Books I own' ? 'No unread books you own yet. Mark some books as Owned and Unread.' : 'Your wishlist is empty. Add books with ownership set to Wishlist.'}
          </p>
        ) : (
          <div className="stack" style={{ borderTop: '1px solid var(--line)', paddingTop: 16, gap: 12 }}>
            <div className="row" style={{ gap: 14, alignItems: 'flex-start' }}>
              <Cover book={pick.book} width={78} />
              <div className="stack" style={{ gap: 4 }}>
                <span className="eyebrow" style={{ fontSize: 10 }}>Your next read</span>
                <span style={{ fontFamily: 'var(--serif)', fontSize: 21, lineHeight: 1.1 }}>{pick.book.title}</span>
                <span className="small muted">{authorLine(pick.book)}</span>
              </div>
            </div>
            <p className="label">Why this book</p>
            <ul className="stack" style={{ margin: 0, padding: 0, listStyle: 'none', gap: 6 }}>
              {pick.reasons.map((r) => (
                <li key={r} className="row small" style={{ gap: 8, alignItems: 'flex-start', lineHeight: 1.4 }}>
                  <span style={{ color: 'var(--green)', flexShrink: 0, marginTop: 1 }}><Svg i="check" size={16} stroke={2.4} /></span>{r}
                </li>
              ))}
            </ul>
            <div className="row">
              <button className="btn" style={{ flex: 1 }} disabled={picks.length < 2} onClick={() => setSkip(skip + 1)}>Another idea</button>
              <Link to={`/book/${pick.book.id}`} className="btn primary" style={{ flex: 1 }}>View book</Link>
            </div>
          </div>
        )}
      </section>

      {rows.length > 0 && (
        <section className="stack">
          <h2 style={{ fontSize: 20 }}>Picked for you</h2>
          {rows.map((r) => (
            <Link key={r.kind} to={`/book/${r.book.id}`} className="card tight row" style={{ gap: 12, color: 'var(--ink)' }}>
              <Cover book={r.book} width={40} to={false} />
              <span className="stack" style={{ gap: 2, minWidth: 0 }}>
                <span className="eyebrow" style={{ fontSize: 10 }}>{r.kind}</span>
                <span style={{ fontFamily: 'var(--serif)', fontSize: 17 }}>{r.book.title}</span>
                <span className="xs muted">{r.why}</span>
              </span>
            </Link>
          ))}
        </section>
      )}

      <SomethingNew books={books} />
    </main>
  )
}

/** Pulls books from the reader's favourite subject on Open Library that aren't in their library yet. */
function SomethingNew({ books }: { books: Book[] }) {
  const [items, setItems] = useState<SearchResult[] | null>(null)
  const topSubject = useMemo(() => {
    const counts = new Map<string, number>()
    for (const b of books) if ((b.rating ?? 0) >= 4) for (const s of b.subjects.slice(0, 3)) counts.set(s, (counts.get(s) ?? 0) + 1)
    return [...counts].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 'fantasy'
  }, [books])
  useEffect(() => {
    const ctl = new AbortController()
    const have = new Set(books.map((b) => b.title.toLowerCase()))
    booksForSubject(topSubject, ctl.signal)
      .then((r) => setItems(r.filter((x) => !have.has(x.title.toLowerCase())).slice(0, 10)))
      .catch(() => setItems([]))
    return () => ctl.abort()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [topSubject])
  if (!items?.length) return null
  const want = async (r: SearchResult) => {
    await db.books.add({ ...resultToBook(r), status: 'Want to read', ownership: 'Wishlist', readCount: 0, addedAt: now(), updatedAt: now() })
    toast(`Added "${r.title}" to your wishlist`)
    setItems(items.filter((i) => i !== r))
  }
  return (
    <section className="stack">
      <div className="between"><h2 style={{ fontSize: 20 }}>Something new</h2><span className="xs muted">Because you like {topSubject.toLowerCase()}</span></div>
      <div className="hscroll">
        {items.map((r) => (
          <div key={r.olKey} className="stack" style={{ width: 96, flexShrink: 0, gap: 6 }}>
            <Cover book={r} width={96} to={false} />
            <span className="xs" style={{ lineHeight: 1.3 }}>{r.title}</span>
            <button className="link-btn" style={{ textAlign: 'left' }} onClick={() => want(r)}>+ Wishlist</button>
          </div>
        ))}
      </div>
    </section>
  )
}
