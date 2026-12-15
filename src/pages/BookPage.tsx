import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, deleteBook, FORMATS, MOODS, now, OWNERSHIPS, READING_STATUSES, setStatus, updateBook, type Book, type Format } from '../db'
import { BackButton, Cover, Pills, Sheet, Stars, Svg, toast } from '../components/ui'
import { authorLine, daysBetween, fmtDate } from '../lib/format'
import { SeriesList } from '../components/SeriesList'
import { useSeriesInfo } from '../lib/hooks'
import { enrichBook, mergeSeries } from '../lib/series'

export default function BookPage() {
  const id = Number(useParams().id)
  const nav = useNavigate()
  const book = useLiveQuery(() => db.books.get(id), [id])
  const copies = useLiveQuery(() => db.copies.where('bookId').equals(id).toArray(), [id])
  const journal = useLiveQuery(() => db.journal.where('bookId').equals(id).reverse().sortBy('createdAt'), [id])
  const shelves = useLiveQuery(() => db.shelves.filter((s) => s.kind === 'manual').toArray(), [])
  const [editing, setEditing] = useState(false)
  const [addingCopy, setAddingCopy] = useState(false)
  const [note, setNote] = useState<'note' | 'quote' | null>(null)
  const [review, setReview] = useState<string | null>(null)
  const [findingSeries, setFindingSeries] = useState(false)
  const seriesName = book?.seriesName
  const seriesBooks = useLiveQuery(() => (seriesName ? db.books.where('seriesName').equals(seriesName).toArray() : []), [seriesName])
  const seriesInfo = useSeriesInfo(seriesName)

  if (book === undefined || !copies || !journal || !shelves) return null
  if (book === null) return <main className="page"><BackButton /><p>This book isn't in your library.</p></main>

  const took = daysBetween(book.startedAt, book.finishedAt)

  return (
    <main className="page" style={{ gap: 22 }}>
      <div className="between" style={{ alignItems: 'center' }}>
        <BackButton />
        <button className="link-btn" onClick={() => setEditing(true)}>Edit details</button>
      </div>

      <header className="row" style={{ gap: 18, alignItems: 'flex-end' }}>
        <Cover book={book} width={120} to={false} />
        <div className="stack" style={{ gap: 6, minWidth: 0 }}>
          <h1 style={{ fontSize: 28, lineHeight: 1.05 }}>{book.title}</h1>
          <p className="small muted">
            {book.authors.length
              ? book.authors.map((a, i) => <span key={a}>{i > 0 && ', '}<Link to={`/author/${encodeURIComponent(a)}`}>{a}</Link></span>)
              : authorLine(book)}
          </p>
          {book.seriesName && (
            <Link to={`/series/${encodeURIComponent(book.seriesName)}`} className="small" style={{ fontWeight: 600, color: 'var(--wine)' }}>
              {book.seriesName}{book.seriesPosition != null ? ` · Book ${book.seriesPosition}` : ''} ›
            </Link>
          )}
          <p className="xs muted">{[book.subjects[0], book.year, book.pages && `${book.pages} pages`].filter(Boolean).join(' · ')}</p>
        </div>
      </header>

      <section className="card stack" style={{ gap: 14 }}>
        <div className="stack" style={{ gap: 8 }}>
          <p className="label">Reading status</p>
          <Pills label="Reading status" options={READING_STATUSES} value={book.status} onChange={(s) => { navigator.vibrate?.(8); setStatus(book, s) }} />
        </div>
        <div style={{ height: 1, background: 'var(--line)' }} />
        <div className="stack" style={{ gap: 8 }}>
          <p className="label">Ownership</p>
          <Pills label="Ownership" tone="wine" options={OWNERSHIPS} value={book.ownership} onChange={(o) => updateBook(id, { ownership: o })} />
          {book.ownership === 'Lent out' && (
            <input className="input" placeholder="Lent to whom?" defaultValue={book.lentTo} onBlur={(e) => updateBook(id, { lentTo: e.target.value })} />
          )}
        </div>
      </section>

      <section className="stack" style={{ alignItems: 'center', gap: 6 }}>
        <p className="label">Your rating</p>
        <Stars value={book.rating} onChange={(r) => updateBook(id, { rating: r })} />
        <p style={{ fontFamily: 'var(--serif)', fontSize: 22 }}>{book.rating ? `${book.rating} / 5` : 'Not rated'}</p>
        <p className="xs muted">Tap a star again for a half star</p>
      </section>

      {book.seriesName && seriesBooks ? (
        <section className="stack">
          <div className="between">
            <h2 style={{ fontSize: 20 }}>In this series</h2>
            <Link to={`/series/${encodeURIComponent(book.seriesName)}`} className="small" style={{ fontWeight: 600 }}>See series</Link>
          </div>
          <SeriesList entries={mergeSeries(seriesBooks, seriesInfo)} info={seriesInfo} currentId={book.id} compact />
        </section>
      ) : (
        <section className="card tight row" style={{ gap: 12 }}>
          <span className="small muted" style={{ flex: 1 }}>
            {findingSeries ? 'Looking for a series…' : book.seriesChecked ? 'No series found for this book.' : 'Not checked for a series yet.'}
          </span>
          <button
            className="btn small"
            disabled={findingSeries}
            onClick={async () => {
              setFindingSeries(true)
              try {
                const m = await enrichBook(book)
                toast(m ? `Found: ${m.name}` : 'No series found. You can set one under Edit details.')
              } catch {
                toast("Couldn't reach the book databases. Try again later.")
              }
              setFindingSeries(false)
            }}
          >
            Find series
          </button>
        </section>
      )}

      <section className="stack">
        <h2 style={{ fontSize: 20 }}>Your reading history</h2>
        <div className="card tight stack small" style={{ gap: 10 }}>
          <div className="between"><span>Times read</span><span className="muted">{book.readCount}</span></div>
          {book.startedAt && <div className="between"><span>{book.status === 'Reading' ? 'Started' : 'Last started'}</span><span className="muted">{fmtDate(book.startedAt)}</span></div>}
          {book.finishedAt && <div className="between"><span>Last finished</span><span className="muted">{fmtDate(book.finishedAt)}{took ? ` · ${took} days` : ''}</span></div>}
          <div className="between"><span>Added</span><span className="muted">{fmtDate(book.addedAt)}</span></div>
          {book.status === 'Finished' && <button className="btn small" onClick={() => setStatus(book, 'Reading').then(() => nav('/reading'))}>Start a reread</button>}
          {(book.status === 'Unread' || book.status === 'Want to read' || book.status === 'On hold') && (
            <button className="btn primary small" onClick={() => setStatus(book, 'Reading').then(() => nav('/reading'))}>Start reading</button>
          )}
        </div>
      </section>

      <section className="stack">
        <div className="between"><h2 style={{ fontSize: 20 }}>Your copies</h2><button className="link-btn" onClick={() => setAddingCopy(true)}>+ Add copy</button></div>
        {copies.length === 0 ? (
          <p className="small muted">No copies recorded. Add the formats you have: paperback, ebook, audiobook…</p>
        ) : (
          <div className="list">
            {copies.map((c) => (
              <div key={c.id} className="list-row">
                <span className="stack" style={{ gap: 2, flex: 1 }}>
                  <span style={{ fontSize: 14, fontWeight: 600 }}>{c.format}{c.signed ? ' · Signed' : ''}{c.publisher ? ` · ${c.publisher}` : ''}</span>
                  <span className="xs muted">{[c.location, c.acquiredAt && `acquired ${fmtDate(c.acquiredAt)}`, c.price].filter(Boolean).join(' · ') || 'No details'}</span>
                </span>
                <button className="icon-btn plain" style={{ width: 36, height: 36 }} aria-label={`Remove ${c.format} copy`} onClick={() => db.copies.delete(c.id!)}><Svg i="trash" size={16} stroke={2} /></button>
              </div>
            ))}
          </div>
        )}
        {copies.length > 1 && <p className="xs muted">All copies share one reading history.</p>}
      </section>

      <section className="stack">
        <div className="between">
          <h2 style={{ fontSize: 20 }}>Review</h2>
          <button className="link-btn" onClick={() => setReview(book.review ?? '')}>{book.review ? 'Edit' : 'Write'}</button>
        </div>
        {book.review ? <p className="card tight" style={{ lineHeight: 1.5, whiteSpace: 'pre-wrap' }}>{book.review}</p> : <p className="italic muted" style={{ fontSize: 16 }}>Add your thoughts and favourite moments.</p>}
      </section>

      <section className="stack">
        <div className="between">
          <h2 style={{ fontSize: 20 }}>Notes &amp; quotes</h2>
          <span className="row" style={{ gap: 14 }}>
            <button className="link-btn" onClick={() => setNote('note')}>+ Note</button>
            <button className="link-btn" onClick={() => setNote('quote')}>+ Quote</button>
          </span>
        </div>
        {journal.map((j) => (
          <div key={j.id} className="card tight stack" style={{ gap: 6 }}>
            <span className={`tag ${j.kind === 'note' ? 'green' : ''}`} style={{ alignSelf: 'flex-start' }}>{j.kind}{j.page ? ` · p. ${j.page}` : ''}</span>
            <p style={j.kind === 'quote' ? { fontFamily: 'var(--serif)', fontStyle: 'italic', fontSize: 16, lineHeight: 1.4 } : { fontSize: 14, lineHeight: 1.45 }}>{j.text}</p>
            <div className="between"><span className="xs muted">{fmtDate(j.createdAt)}</span><button className="link-btn" style={{ color: 'var(--muted)' }} onClick={() => db.journal.delete(j.id!)}>Delete</button></div>
          </div>
        ))}
      </section>

      <section className="stack">
        <h2 style={{ fontSize: 20 }}>Mood</h2>
        <div className="pills">
          {MOODS.map((m) => (
            <button key={m} className="pill" aria-pressed={book.moods.includes(m)} onClick={() => updateBook(id, { moods: book.moods.includes(m) ? book.moods.filter((x) => x !== m) : [...book.moods, m] })}>{m}</button>
          ))}
        </div>
        <p className="xs muted">Used by "Help me choose".</p>
      </section>

      {shelves.length > 0 && (
        <section className="stack">
          <h2 style={{ fontSize: 20 }}>On your shelves</h2>
          <div className="pills">
            {shelves.map((s) => {
              const on = s.bookIds.includes(id)
              return <button key={s.id} className="pill wine" aria-pressed={on} onClick={() => db.shelves.update(s.id!, { bookIds: on ? s.bookIds.filter((b) => b !== id) : [...s.bookIds, id] })}>{s.name}</button>
            })}
          </div>
        </section>
      )}

      <button className="btn" style={{ color: 'var(--wine)' }} onClick={async () => { if (confirm(`Remove "${book.title}" and its notes and sessions from your library?`)) { await deleteBook(id); toast('Book removed'); nav('/library') } }}>
        Remove from library
      </button>

      {editing && <EditDetails book={book} onClose={() => setEditing(false)} />}
      {addingCopy && <AddCopy bookId={id} onClose={() => setAddingCopy(false)} />}
      {note && <AddNote bookId={id} kind={note} page={book.currentPage} onClose={() => setNote(null)} />}
      {review !== null && (
        <Sheet label="Review" onClose={() => setReview(null)}>
          <h2 className="h2" style={{ fontSize: 24 }}>Your review</h2>
          <textarea className="input" style={{ minHeight: 200 }} value={review} onChange={(e) => setReview(e.target.value)} autoFocus />
          <button className="btn primary block" onClick={() => { updateBook(id, { review: review.trim() || undefined }); setReview(null) }}>Save</button>
        </Sheet>
      )}
    </main>
  )
}

function EditDetails({ book, onClose }: { book: Book; onClose: () => void }) {
  const [f, setF] = useState({
    title: book.title,
    authors: book.authors.join(', '),
    year: book.year?.toString() ?? '',
    pages: book.pages?.toString() ?? '',
    seriesName: book.seriesName ?? '',
    seriesPosition: book.seriesPosition?.toString() ?? '',
    coverUrl: book.coverUrl ?? '',
  })
  const field = (k: keyof typeof f, label: string, mode?: 'numeric' | 'decimal') => (
    <label className="form-label">{label}<input className="input" inputMode={mode} value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} /></label>
  )
  const save = async () => {
    await updateBook(book.id!, {
      title: f.title.trim() || book.title,
      authors: f.authors.split(',').map((a) => a.trim()).filter(Boolean),
      year: Number(f.year) || undefined,
      pages: Number(f.pages) || undefined,
      seriesName: f.seriesName.trim() || undefined,
      seriesPosition: f.seriesPosition ? Number(f.seriesPosition) : undefined,
      coverUrl: f.coverUrl.trim() || undefined,
    })
    // A new series name means the cached link to the published series no longer applies: look it up again.
    if ((f.seriesName.trim() || undefined) !== book.seriesName) {
      await updateBook(book.id!, { seriesQid: undefined, seriesChecked: false })
      const fresh = await db.books.get(book.id!)
      if (fresh?.seriesName) enrichBook(fresh).catch(() => {})
    }
    onClose()
  }
  return (
    <Sheet label="Edit details" onClose={onClose}>
      <h2 className="h2" style={{ fontSize: 24 }}>Edit details</h2>
      {field('title', 'Title')}
      {field('authors', 'Authors (comma separated)')}
      <div className="grid2">{field('year', 'Year', 'numeric')}{field('pages', 'Pages', 'numeric')}</div>
      <div className="grid2" style={{ gridTemplateColumns: '2fr 1fr' }}>{field('seriesName', 'Series')}{field('seriesPosition', 'Book #', 'decimal')}</div>
      <p className="xs muted">Use decimals for novellas between books, like 2.5.</p>
      {field('coverUrl', 'Cover image URL')}
      <button className="btn primary block" onClick={save}>Save</button>
    </Sheet>
  )
}

function AddCopy({ bookId, onClose }: { bookId: number; onClose: () => void }) {
  const [format, setFormat] = useState<Format>('Paperback')
  const [location, setLocation] = useState('')
  const [publisher, setPublisher] = useState('')
  const [price, setPrice] = useState('')
  const [signed, setSigned] = useState(false)
  return (
    <Sheet label="Add a copy" onClose={onClose}>
      <h2 className="h2" style={{ fontSize: 24 }}>Add a copy</h2>
      <Pills label="Format" options={FORMATS} value={format} onChange={setFormat} />
      <label className="form-label">Edition or publisher<input className="input" value={publisher} onChange={(e) => setPublisher(e.target.value)} placeholder="Gollancz, 2009" /></label>
      <label className="form-label">Where it lives<input className="input" value={location} onChange={(e) => setLocation(e.target.value)} placeholder="Living room · shelf 2" /></label>
      <label className="form-label">Price paid<input className="input" value={price} onChange={(e) => setPrice(e.target.value)} placeholder="£9.99" /></label>
      <label className="row small"><input type="checkbox" checked={signed} onChange={(e) => setSigned(e.target.checked)} style={{ width: 20, height: 20 }} /> Signed copy</label>
      <button className="btn primary block" onClick={async () => {
        await db.copies.add({ bookId, format, location: location || undefined, publisher: publisher || undefined, price: price || undefined, signed, acquiredAt: now() })
        await updateBook(bookId, { ownership: 'Owned' })
        onClose()
      }}>Add copy</button>
    </Sheet>
  )
}

export function AddNote({ bookId, kind, page, onClose }: { bookId: number; kind: 'note' | 'quote'; page?: number; onClose: () => void }) {
  const [text, setText] = useState('')
  const [p, setP] = useState(page?.toString() ?? '')
  return (
    <Sheet label={kind === 'quote' ? 'Save a quote' : 'Add a note'} onClose={onClose}>
      <h2 className="h2" style={{ fontSize: 24 }}>{kind === 'quote' ? 'Save a quote' : 'Add a note'}</h2>
      <textarea className="input" value={text} onChange={(e) => setText(e.target.value)} placeholder={kind === 'quote' ? 'The passage…' : 'Your thoughts…'} autoFocus />
      <label className="form-label">Page<input className="input" inputMode="numeric" value={p} onChange={(e) => setP(e.target.value)} /></label>
      <button className="btn primary block" disabled={!text.trim()} onClick={async () => {
        await db.journal.add({ bookId, kind, text: text.trim(), page: Number(p) || undefined, createdAt: now() })
        onClose()
      }}>Save</button>
    </Sheet>
  )
}
