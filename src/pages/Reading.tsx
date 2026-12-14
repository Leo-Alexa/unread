import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, now, setStatus, updateBook, type Book } from '../db'
import { Bar, Cover, Sheet, Stars, Svg, toast } from '../components/ui'
import { authorLine, fmtDate, progressPct } from '../lib/format'
import { finishedIn, useBooks, useGoal, useSessions } from '../lib/hooks'
import { nextInSeries, readingPace } from '../lib/recommend'
import { AddNote } from './BookPage'

interface Timer {
  bookId: number
  startedAt: string
  runningSince?: number
  elapsed: number
  startPage: number
}
const KEY = 'unread-timer'
const loadTimer = (): Timer | null => JSON.parse(localStorage.getItem(KEY) ?? 'null')
const saveTimer = (t: Timer | null) => (t ? localStorage.setItem(KEY, JSON.stringify(t)) : localStorage.removeItem(KEY))
const secondsOf = (t: Timer | null) => (t ? t.elapsed + (t.runningSince ? Math.floor((Date.now() - t.runningSince) / 1000) : 0) : 0)
const clock = (s: number) => {
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60
  return (h ? `${h}:` : '') + `${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`
}

export default function Reading() {
  const books = useBooks()
  const sessions = useSessions()
  const [selected, setSelected] = useState<number>()
  const [timer, setTimer] = useState<Timer | null>(loadTimer)
  const [, tick] = useState(0)
  const [finishing, setFinishing] = useState<Book | null>(null)
  const [note, setNote] = useState<'note' | 'quote' | null>(null)

  useEffect(() => {
    if (!timer?.runningSince) return
    const i = setInterval(() => tick((n) => n + 1), 1000)
    return () => clearInterval(i)
  }, [timer?.runningSince])

  const active = (books ?? []).filter((b) => b.status === 'Reading').sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
  const book = active.find((b) => b.id === (selected ?? timer?.bookId)) ?? active[0]
  const journal = useLiveQuery(() => (book ? db.journal.where('bookId').equals(book.id!).reverse().sortBy('createdAt') : []), [book?.id])
  if (!books || !sessions) return null

  const onHold = books.filter((b) => b.status === 'On hold')
  const pace = readingPace(sessions)

  if (!book) {
    return (
      <main className="page">
        <h1 className="h1">Reading</h1>
        <div className="empty">
          <p className="muted">You're not reading anything right now.</p>
          <Link to="/discover" className="btn primary">Help me choose</Link>
          <Link to="/library?filter=Unread" className="btn">Browse your unread books</Link>
        </div>
        <Paused books={onHold} />
        {finishing && <FinishSheet book={finishing} onClose={() => setFinishing(null)} />}
      </main>
    )
  }

  const t = timer?.bookId === book.id ? timer : null
  const secs = secondsOf(t)
  const page = book.currentPage ?? 0
  const left = book.pages ? book.pages - page : undefined
  const hrsLeft = left != null ? left / pace : undefined
  const recent = sessions.filter((s) => s.startedAt > new Date(Date.now() - 14 * 86400000).toISOString())
  const pagesPerDay = Math.max(10, Math.round(recent.reduce((n, s) => n + Math.max(0, (s.toPage ?? 0) - (s.fromPage ?? 0)), 0) / 14) || 30)
  const finishDate = left ? new Date(Date.now() + Math.ceil(left / pagesPerDay) * 86400000).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) : undefined

  const setPage = (p: number) => {
    const v = Math.max(0, book.pages ? Math.min(book.pages, p) : p)
    navigator.vibrate?.(6)
    updateBook(book.id!, { currentPage: v })
  }
  const start = () => {
    const next: Timer = t ? { ...t, runningSince: Date.now() } : { bookId: book.id!, startedAt: now(), runningSince: Date.now(), elapsed: 0, startPage: page }
    if (timer && timer.bookId !== book.id) stop(timer)
    setTimer(next); saveTimer(next)
  }
  const pause = () => {
    if (!t) return
    const next = { ...t, elapsed: secondsOf(t), runningSince: undefined }
    setTimer(next); saveTimer(next)
  }
  async function stop(tm = t) {
    if (!tm) return
    const seconds = secondsOf(tm)
    const b = books!.find((x) => x.id === tm.bookId)
    if (seconds >= 30) {
      await db.sessions.add({ bookId: tm.bookId, startedAt: tm.startedAt, endedAt: now(), seconds, fromPage: tm.startPage, toPage: b?.currentPage ?? tm.startPage })
      toast(`Session saved · ${clock(seconds)}`)
    }
    setTimer(null); saveTimer(null)
  }

  return (
    <main className="page" style={{ gap: 20 }}>
      <h1 className="h1">Reading</h1>
      {active.length > 1 && (
        <div className="hscroll" style={{ gap: 8, paddingBottom: 0 }}>
          {active.map((b) => (
            <button key={b.id} className="pill" aria-pressed={b.id === book.id} onClick={() => setSelected(b.id)}>{b.title} · {progressPct(b)}%</button>
          ))}
        </div>
      )}

      <section className="card night stack" style={{ gap: 14, padding: 20, borderRadius: 22 }}>
        <div className="row" style={{ gap: 14 }}>
          <Cover book={book} width={56} />
          <div className="stack" style={{ gap: 3, minWidth: 0 }}>
            {book.readCount > 0 && <span className="label" style={{ color: 'var(--gold-soft)' }}>Reread #{book.readCount + 1}</span>}
            <span style={{ fontFamily: 'var(--serif)', fontSize: 20 }}>{book.title}</span>
            <span className="xs" style={{ opacity: 0.75 }}>{authorLine(book)}</span>
          </div>
        </div>
        <div className="stack" style={{ alignItems: 'center', gap: 4, padding: '6px 0' }}>
          <span className="label" style={{ color: 'rgba(247,243,234,.7)' }}>{t?.runningSince ? 'Reading session' : t ? 'Paused' : 'Ready when you are'}</span>
          <span style={{ fontFamily: 'var(--serif)', fontSize: 54, lineHeight: 1, fontVariantNumeric: 'tabular-nums' }} aria-live="off">{clock(secs)}</span>
        </div>
        <div className="row">
          {t?.runningSince ? (
            <button className="btn block" style={{ flex: 1, background: '#f7f3ea', color: '#1f1e1c', borderColor: 'transparent' }} onClick={pause}>Pause</button>
          ) : (
            <button className="btn block" style={{ flex: 1, background: 'var(--gold-soft)', color: '#1f1e1c', borderColor: 'transparent' }} onClick={start}>{t ? 'Resume' : 'Start session'}</button>
          )}
          {t ? (
            <button className="btn" style={{ minHeight: 50, color: '#f7f3ea', borderColor: 'rgba(247,243,234,.4)' }} onClick={() => stop()}>End</button>
          ) : (
            <button className="btn" style={{ minHeight: 50, color: '#f7f3ea', borderColor: 'rgba(247,243,234,.4)' }} onClick={() => { setFinishing(book); setStatus(book, 'Finished') }}>Finished it</button>
          )}
        </div>
      </section>

      <section className="card stack" style={{ gap: 12 }}>
        <div className="between"><h2 style={{ fontSize: 19 }}>Update progress</h2>{!book.pages && <span className="xs muted">Add page count on the book page</span>}</div>
        <div className="row" style={{ justifyContent: 'space-between' }}>
          <button className="btn" style={{ width: 52, padding: 0 }} aria-label="Back 10 pages" onClick={() => setPage(page - 10)}>−10</button>
          <button className="btn" style={{ width: 44, padding: 0 }} aria-label="Back 1 page" onClick={() => setPage(page - 1)}>−</button>
          <label className="stack" style={{ alignItems: 'center', gap: 0 }}>
            <span className="sr">Current page</span>
            <input type="number" inputMode="numeric" value={page} onChange={(e) => setPage(Number(e.target.value) || 0)}
              style={{ width: 90, textAlign: 'center', border: 0, background: 'none', fontFamily: 'var(--serif)', fontSize: 34, fontVariantNumeric: 'tabular-nums' }} />
            <span className="xs muted">{book.pages ? `of ${book.pages.toLocaleString()}` : 'page'}</span>
          </label>
          <button className="btn" style={{ width: 44, padding: 0 }} aria-label="Forward 1 page" onClick={() => setPage(page + 1)}>+</button>
          <button className="btn primary" style={{ width: 52, padding: 0 }} aria-label="Forward 10 pages" onClick={() => setPage(page + 10)}>+10</button>
        </div>
        <Bar pct={progressPct(book)} />
        <div className="grid3" style={{ textAlign: 'center' }}>
          <div><p style={{ fontFamily: 'var(--serif)', fontSize: 20 }}>{progressPct(book)}%</p><p className="xs muted">complete</p></div>
          <div><p style={{ fontFamily: 'var(--serif)', fontSize: 20 }}>{hrsLeft != null ? `~${Math.round(hrsLeft)}h` : '–'}</p><p className="xs muted">left at {pace} p/h</p></div>
          <div><p style={{ fontFamily: 'var(--serif)', fontSize: 20 }}>{finishDate ?? '–'}</p><p className="xs muted">est. finish</p></div>
        </div>
        <button className="link-btn" style={{ alignSelf: 'flex-start', color: 'var(--muted)' }} onClick={() => setStatus(book, 'On hold')}>Put on hold</button>
      </section>

      <section className="stack">
        <div className="between">
          <h2 style={{ fontSize: 19 }}>Journal</h2>
          <span className="row" style={{ gap: 14 }}>
            <button className="link-btn" onClick={() => setNote('note')}>+ Note</button>
            <button className="link-btn" onClick={() => setNote('quote')}>+ Quote</button>
          </span>
        </div>
        {journal?.length === 0 && <p className="small muted">Notes and favourite passages you save while reading appear here.</p>}
        {journal?.map((j) => (
          <div key={j.id} className="card tight stack" style={{ gap: 6 }}>
            <span className={`tag ${j.kind === 'note' ? 'green' : ''}`} style={{ alignSelf: 'flex-start' }}>{j.kind}{j.page ? ` · p. ${j.page}` : ''}</span>
            <p style={j.kind === 'quote' ? { fontFamily: 'var(--serif)', fontStyle: 'italic', fontSize: 16, lineHeight: 1.4 } : { fontSize: 14, lineHeight: 1.45 }}>{j.text}</p>
            <span className="xs muted">{fmtDate(j.createdAt)}</span>
          </div>
        ))}
      </section>

      <Paused books={onHold} />
      {note && <AddNote bookId={book.id!} kind={note} page={book.currentPage} onClose={() => setNote(null)} />}
      {finishing && <FinishSheet book={finishing} onClose={() => setFinishing(null)} />}
    </main>
  )
}

function Paused({ books }: { books: Book[] }) {
  if (!books.length) return null
  return (
    <section className="stack">
      <h2 style={{ fontSize: 19 }}>On hold</h2>
      {books.map((b) => (
        <div key={b.id} className="card tight row" style={{ gap: 12 }}>
          <Cover book={b} width={40} />
          <span className="stack" style={{ flex: 1, gap: 2 }}><span style={{ fontFamily: 'var(--serif)', fontSize: 16 }}>{b.title}</span><span className="xs muted">Page {b.currentPage ?? 0} · {progressPct(b)}%</span></span>
          <button className="btn small" onClick={() => setStatus(b, 'Reading')}>Resume</button>
        </div>
      ))}
    </section>
  )
}

function FinishSheet({ book, onClose }: { book: Book; onClose: () => void }) {
  const nav = useNavigate()
  const books = useBooks() ?? []
  const goal = useGoal() ?? 24
  const [rating, setRating] = useState(book.rating)
  const after = books.map((b) => (b.id === book.id ? { ...b, status: 'Finished' as const, finishedAt: b.finishedAt ?? now() } : b))
  const next = book.seriesName ? after.find((b) => b.seriesName === book.seriesName && (b.seriesPosition ?? 0) > (book.seriesPosition ?? 0) && b.status !== 'Finished') : nextInSeries(after)[0]
  const count = finishedIn(after).length
  return (
    <Sheet label="Finished book" onClose={onClose}>
      <div className="stack" style={{ alignItems: 'center', textAlign: 'center', gap: 10 }}>
        <span className="eyebrow">{book.readCount > 0 ? 'Reread complete' : 'Book finished'}</span>
        <h2 style={{ fontSize: 26 }}>You finished {book.title}</h2>
        <p className="small muted">{count} of {goal} books this year</p>
        <Stars value={rating} onChange={(r) => { setRating(r); updateBook(book.id!, { rating: r }) }} size={36} />
      </div>
      {next && (
        <Link to={`/book/${next.id}`} className="card tight row" style={{ gap: 12, color: 'var(--ink)' }} onClick={onClose}>
          <Cover book={next} width={40} to={false} />
          <span className="stack" style={{ gap: 2 }}>
            <span className="label" style={{ color: 'var(--green)' }}>Up next{next.ownership === 'Owned' ? ' · on your shelf' : ''}</span>
            <span style={{ fontFamily: 'var(--serif)', fontSize: 17 }}>{next.title}</span>
            <span className="xs muted">{next.seriesName ? `${next.seriesName} · Book ${next.seriesPosition}` : authorLine(next)}</span>
          </span>
          <span className="muted" style={{ marginLeft: 'auto' }}><Svg i="chevron" size={20} stroke={2} /></span>
        </Link>
      )}
      <div className="row">
        <button className="btn" style={{ flex: 1 }} onClick={() => { onClose(); nav(`/book/${book.id}`) }}>Write review</button>
        <button className="btn primary" style={{ flex: 1 }} onClick={onClose}>Done</button>
      </div>
    </Sheet>
  )
}
