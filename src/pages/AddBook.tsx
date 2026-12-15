import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { BrowserMultiFormatReader, type IScannerControls } from '@zxing/browser'
import { BarcodeFormat, DecodeHintType } from '@zxing/library'
import { db, FORMATS, now, type Book, type Format, type Ownership, type ReadingStatus } from '../db'
import { Cover, Pills, Segmented, Svg, toast } from '../components/ui'
import { authorLine } from '../lib/format'
import { inferMoods } from '../lib/moods'
import { cacheMembers, enrichBook, lookupSeries, type SeriesMatch } from '../lib/series'
import { looksLikeIsbn, lookupIsbn, resultToBook, searchBooks, type SearchResult } from '../lib/openlibrary'

type Mode = 'Scan' | 'Search' | 'Manual'
const STATUS_OPTS = ['Want to read', 'Unread', 'Reading', 'Finished'] as const
const OWN_OPTS = ['Owned', 'Wishlist', 'Borrowed', 'On order', 'Not owned'] as const

export default function AddBook() {
  const [params] = useSearchParams()
  const nav = useNavigate()
  const [mode, setMode] = useState<Mode>((params.get('mode') as Mode) ?? 'Search')
  const [found, setFound] = useState<SearchResult | null>(null)
  const [batch, setBatch] = useState(0)

  return (
    <main className="page" style={{ gap: 16 }}>
      <div className="between" style={{ alignItems: 'center' }}>
        <h1 style={{ fontSize: 28 }}>Add a book</h1>
        <button className="icon-btn plain" aria-label="Close" onClick={() => (history.length > 1 ? nav(-1) : nav('/library'))}><Svg i="close" size={18} stroke={2.2} /></button>
      </div>
      <Segmented label="How to add" options={['Scan', 'Search', 'Manual'] as const} value={mode} onChange={(m) => { setMode(m); setFound(null) }} />

      {mode === 'Scan' && !found && <Scanner batch={batch} onFound={setFound} />}
      {mode === 'Search' && !found && <Search initial={params.get('q') ?? ''} onPick={setFound} />}
      {mode === 'Manual' && <Manual />}
      {found && (
        <Confirm
          result={found}
          onCancel={() => setFound(null)}
          onAdded={() => { setFound(null); if (mode === 'Scan') setBatch((n) => n + 1) }}
        />
      )}
    </main>
  )
}

function Scanner({ onFound, batch }: { onFound: (r: SearchResult) => void; batch: number }) {
  const video = useRef<HTMLVideoElement>(null)
  const [state, setState] = useState<'starting' | 'scanning' | 'looking' | 'error'>('starting')
  const [msg, setMsg] = useState('')
  const [typed, setTyped] = useState('')
  const busy = useRef(false)

  const lookup = async (isbn: string) => {
    if (busy.current) return
    busy.current = true
    setState('looking')
    navigator.vibrate?.(20)
    try {
      const r = await lookupIsbn(isbn)
      if (r) onFound(r)
      else { setMsg(`No match for ISBN ${isbn}. Try Search or Manual.`); setState('scanning') }
    } catch {
      setMsg("Couldn't reach Open Library. Check your connection.")
      setState('scanning')
    } finally {
      busy.current = false
    }
  }

  useEffect(() => {
    let controls: IScannerControls | undefined
    let cancelled = false
    const hints = new Map([[DecodeHintType.POSSIBLE_FORMATS, [BarcodeFormat.EAN_13, BarcodeFormat.UPC_A, BarcodeFormat.EAN_8]]])
    const reader = new BrowserMultiFormatReader(hints)
    reader
      .decodeFromConstraints({ video: { facingMode: 'environment' } }, video.current!, (res) => {
        const text = res?.getText()
        if (text && looksLikeIsbn(text) && !busy.current) lookup(text)
      })
      .then((c) => { if (cancelled) c.stop(); else { controls = c; setState('scanning') } })
      .catch((e: Error) => {
        setState('error')
        setMsg(e.name === 'NotAllowedError' ? 'Camera access was blocked. Allow it in Settings › Safari › Camera, or type the ISBN below.' : 'No camera available here. Type the ISBN below instead.')
      })
    return () => { cancelled = true; controls?.stop() }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return (
    <div className="stack" style={{ gap: 12 }}>
      <div className="viewfinder">
        <video ref={video} muted playsInline />
        {state !== 'error' && <><div className="frame" /><div className="scanline" /></>}
        <span style={{ position: 'absolute', bottom: 10, left: 0, right: 0, textAlign: 'center', fontSize: 12, color: 'rgba(247,243,234,.9)' }}>
          {state === 'starting' ? 'Starting camera…' : state === 'looking' ? 'Looking it up…' : state === 'error' ? '' : `Point at the barcode on the back${batch ? ` · ${batch} added this session` : ''}`}
        </span>
      </div>
      {msg && <p className="small" style={{ color: 'var(--wine)' }}>{msg}</p>}
      <form className="row" onSubmit={(e) => { e.preventDefault(); if (looksLikeIsbn(typed)) lookup(typed.replace(/[-\s]/g, '')) }}>
        <input className="input" inputMode="numeric" placeholder="Or type an ISBN" value={typed} onChange={(e) => setTyped(e.target.value)} aria-label="ISBN" />
        <button className="btn primary" disabled={!looksLikeIsbn(typed)}>Find</button>
      </form>
    </div>
  )
}

function Search({ initial, onPick }: { initial: string; onPick: (r: SearchResult) => void }) {
  const [q, setQ] = useState(initial)
  const [results, setResults] = useState<SearchResult[] | null>(null)
  const [err, setErr] = useState('')
  useEffect(() => {
    if (q.trim().length < 2) { setResults(null); return }
    const ctl = new AbortController()
    const t = setTimeout(() => {
      setErr('')
      searchBooks(q, ctl.signal).then(setResults).catch((e) => { if (e.name !== 'AbortError') setErr("Couldn't reach Open Library. Check your connection.") })
    }, 350)
    return () => { clearTimeout(t); ctl.abort() }
  }, [q])
  return (
    <div className="stack">
      <label className="field">
        <Svg i="search" size={18} stroke={2} />
        <span className="sr">Search by title, author or ISBN</span>
        <input type="search" autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Title, author or ISBN" enterKeyHint="search" />
      </label>
      {err && <p className="small" style={{ color: 'var(--wine)' }}>{err}</p>}
      {results?.length === 0 && <p className="small muted">No results. Try different words, or add it manually.</p>}
      {results?.map((r) => (
        <button key={r.olKey + (r.isbn ?? '')} className="card tight row" style={{ gap: 12, textAlign: 'left' }} onClick={() => onPick(r)}>
          <Cover book={r} width={44} to={false} />
          <span className="stack" style={{ gap: 2, minWidth: 0 }}>
            <span style={{ fontFamily: 'var(--serif)', fontSize: 17 }}>{r.title}</span>
            <span className="xs muted">{[authorLine(r), r.year, r.pages && `${r.pages} pages`].filter(Boolean).join(' · ')}</span>
          </span>
        </button>
      ))}
      <p className="xs muted">Book data from Open Library.</p>
    </div>
  )
}

function Confirm({ result, onCancel, onAdded }: { result: SearchResult; onCancel: () => void; onAdded: () => void }) {
  const [status, setStatus] = useState<ReadingStatus>('Unread')
  const [own, setOwn] = useState<Ownership>('Owned')
  const [format, setFormat] = useState<Format>('Paperback')
  const [seriesName, setSeriesName] = useState('')
  const [seriesPosition, setSeriesPosition] = useState('')
  const [dupe, setDupe] = useState<Book | null>(null)
  const [saved, setSaved] = useState<Book | null>(null)
  const [lookup, setLookup] = useState<'looking' | 'found' | 'none' | 'failed'>('looking')
  const [match, setMatch] = useState<SeriesMatch | null>(null)
  const touched = useRef(false)

  useEffect(() => {
    const t = result.title.toLowerCase()
    db.books
      .filter((b) => (!!result.olKey && b.olKey === result.olKey) || (!!result.isbn && b.isbn === result.isbn) || (b.title.toLowerCase() === t && b.authors[0] === result.authors[0]))
      .first()
      .then((d) => setDupe(d ?? null))
    // Look the series up online and prefill it, unless the reader has started typing their own.
    const ctl = new AbortController()
    setLookup('looking')
    lookupSeries(result, ctl.signal)
      .then((m) => {
        setMatch(m)
        setLookup(m ? 'found' : 'none')
        if (m && !touched.current) {
          setSeriesName(m.name)
          setSeriesPosition(m.position != null ? String(m.position) : '')
        }
      })
      .catch((e) => { if (e.name !== 'AbortError') setLookup('failed') })
    return () => ctl.abort()
  }, [result])

  const owning = own === 'Owned' || own === 'On order'
  const add = async () => {
    const book: Book = {
      ...resultToBook(result),
      status: status === 'Unread' && !owning ? 'Want to read' : status,
      ownership: own,
      seriesName: seriesName.trim() || undefined,
      seriesPosition: seriesPosition ? Number(seriesPosition) : undefined,
      seriesQid: match?.qid && match.name === seriesName.trim() ? match.qid : undefined,
      // If the lookup didn't finish, the background check will try again later.
      seriesChecked: lookup === 'found' || lookup === 'none',
      readCount: status === 'Finished' ? 1 : 0,
      startedAt: status === 'Reading' ? now() : undefined,
      finishedAt: status === 'Finished' ? now() : undefined,
      currentPage: status === 'Finished' ? result.pages : undefined,
      addedAt: now(),
      updatedAt: now(),
    }
    const id = (await db.books.add(book)) as number
    if (owning) await db.copies.add({ bookId: id, format, acquiredAt: now() })
    if (book.seriesQid) cacheMembers({ name: book.seriesName!, qid: book.seriesQid }).catch(() => {})
    else if (!book.seriesChecked || (book.seriesName && !match)) enrichBook({ ...book, id }).catch(() => {})
    navigator.vibrate?.(12)
    setSaved({ ...book, id })
  }
  const addCopy = async () => {
    await db.copies.add({ bookId: dupe!.id!, format, acquiredAt: now() })
    await db.books.update(dupe!.id!, { ownership: 'Owned', updatedAt: now() })
    toast(`Added a ${format.toLowerCase()} copy of ${dupe!.title}`)
    onAdded()
  }

  if (saved) {
    return (
      <div className="card stack" role="status" style={{ background: 'var(--green-soft)', borderColor: 'var(--green)', gap: 10 }}>
        <span style={{ fontFamily: 'var(--serif)', fontSize: 20 }}>Added to your library</span>
        <span className="small">{saved.title} · {saved.ownership} · {saved.status}</span>
        <div className="row">
          <button className="btn" style={{ flex: 1 }} onClick={onAdded}>Add another</button>
          <Link to={`/book/${saved.id}`} className="btn primary" style={{ flex: 1 }}>View book</Link>
        </div>
      </div>
    )
  }

  return (
    <div className="stack" style={{ gap: 14 }}>
      <div className="card tight row" style={{ gap: 14, alignItems: 'flex-start' }}>
        <Cover book={result} width={64} to={false} />
        <div className="stack" style={{ gap: 3, minWidth: 0 }}>
          <span style={{ fontFamily: 'var(--serif)', fontSize: 20 }}>{result.title}</span>
          <span className="small muted">{[authorLine(result), result.year].filter(Boolean).join(' · ')}</span>
          {result.pages && <span className="xs muted">{result.pages} pages</span>}
          <button className="link-btn" style={{ alignSelf: 'flex-start' }} onClick={onCancel}>Not this one</button>
        </div>
      </div>

      {dupe && (
        <div className="card tight stack" style={{ background: 'var(--wine-soft)', borderColor: 'var(--wine)', gap: 8 }}>
          <span className="small"><b>Already in your library</b> as {dupe.ownership.toLowerCase()} · {dupe.status.toLowerCase()}. Add this as another copy? It keeps one reading history.</span>
          <Pills label="Format" options={FORMATS} value={format} onChange={setFormat} />
          <div className="row">
            <button className="btn wine small" onClick={addCopy}>Add as another copy</button>
            <Link to={`/book/${dupe.id}`} className="btn small">Open book</Link>
          </div>
        </div>
      )}

      <div className="stack" style={{ gap: 6 }}><p className="label">Reading status</p><Pills label="Reading status" options={STATUS_OPTS} value={status as (typeof STATUS_OPTS)[number]} onChange={setStatus} /></div>
      <div className="stack" style={{ gap: 6 }}><p className="label">Ownership</p><Pills label="Ownership" tone="wine" options={OWN_OPTS} value={own as (typeof OWN_OPTS)[number]} onChange={setOwn} /></div>
      {owning && <div className="stack" style={{ gap: 6 }}><p className="label">Format</p><Pills label="Format" options={FORMATS} value={format} onChange={setFormat} /></div>}
      <div className="grid2" style={{ gridTemplateColumns: '2fr 1fr' }}>
        <label className="form-label">Series<input className="input" value={seriesName} onChange={(e) => { touched.current = true; setSeriesName(e.target.value) }} placeholder={lookup === 'looking' ? 'Looking it up…' : 'None'} /></label>
        <label className="form-label">Book #<input className="input" inputMode="decimal" value={seriesPosition} onChange={(e) => { touched.current = true; setSeriesPosition(e.target.value) }} /></label>
      </div>
      <p className="xs muted" style={{ marginTop: -6 }}>
        {lookup === 'looking' ? 'Finding the series…' : lookup === 'found' ? 'Series found online. Change it if it looks wrong.' : lookup === 'none' ? 'No series found. Type one in if it belongs to one.' : "Couldn't check the series right now. We'll try again later."}
      </p>
      <button className="btn primary block" onClick={add}>{dupe ? 'Add as a separate book anyway' : 'Add to library'}</button>
    </div>
  )
}

function Manual() {
  const nav = useNavigate()
  const [f, setF] = useState({ title: '', author: '', pages: '', year: '', series: '', pos: '', subjects: '' })
  const [status, setStatus] = useState<ReadingStatus>('Unread')
  const [own, setOwn] = useState<Ownership>('Owned')
  const field = (k: keyof typeof f, label: string, ph = '', mode?: 'numeric' | 'decimal') => (
    <label className="form-label">{label}<input className="input" value={f[k]} inputMode={mode} placeholder={ph} onChange={(e) => setF({ ...f, [k]: e.target.value })} /></label>
  )
  const save = async () => {
    const subjects = f.subjects.split(',').map((s) => s.trim()).filter(Boolean)
    const id = await db.books.add({
      title: f.title.trim(), authors: f.author.split(',').map((a) => a.trim()).filter(Boolean),
      pages: Number(f.pages) || undefined, year: Number(f.year) || undefined,
      seriesName: f.series.trim() || undefined, seriesPosition: f.pos ? Number(f.pos) : undefined,
      subjects, moods: inferMoods(subjects), status, ownership: own,
      readCount: status === 'Finished' ? 1 : 0, finishedAt: status === 'Finished' ? now() : undefined, startedAt: status === 'Reading' ? now() : undefined,
      addedAt: now(), updatedAt: now(),
    })
    toast(`Added "${f.title.trim()}"`)
    const added = await db.books.get(id)
    if (added) enrichBook(added).catch(() => {})
    nav(`/book/${id}`, { replace: true })
  }
  return (
    <div className="stack" style={{ gap: 12 }}>
      <p className="small muted">For books Open Library doesn't have.</p>
      {field('title', 'Title')}
      {field('author', 'Author')}
      <div className="grid2">{field('pages', 'Pages', '', 'numeric')}{field('year', 'Year', '', 'numeric')}</div>
      <div className="grid2" style={{ gridTemplateColumns: '2fr 1fr' }}>{field('series', 'Series')}{field('pos', 'Book #', '', 'decimal')}</div>
      {field('subjects', 'Genres', 'Fantasy, mystery')}
      <div className="stack" style={{ gap: 6 }}><p className="label">Reading status</p><Pills options={STATUS_OPTS} value={status as (typeof STATUS_OPTS)[number]} onChange={setStatus} /></div>
      <div className="stack" style={{ gap: 6 }}><p className="label">Ownership</p><Pills tone="wine" options={OWN_OPTS} value={own as (typeof OWN_OPTS)[number]} onChange={setOwn} /></div>
      <button className="btn primary block" disabled={!f.title.trim()} onClick={save}>Add to library</button>
    </div>
  )
}
