import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { isOwned } from '../db'
import { BackButton, Bar, Segmented } from '../components/ui'
import { SeriesList, seriesCounts, splitEntries } from '../components/SeriesList'
import { useBooks, useSeriesInfo } from '../lib/hooks'
import { mergeSeries } from '../lib/series'

export default function SeriesPage() {
  const name = decodeURIComponent(useParams().name ?? '')
  const books = useBooks()
  const info = useSeriesInfo(name)
  const [mode, setMode] = useState<'Main series' | 'Everything'>('Main series')
  if (!books) return null

  const mine = books.filter((b) => b.seriesName === name)
  const entries = mergeSeries(mine, info)
  const { main, extras } = splitEntries(entries)
  const list = mode === 'Main series' && main.length ? main : entries
  const { total, read, owned } = seriesCounts(entries)
  const positions = new Set(main.map((e) => e.position))
  const gaps = info ? [] : Array.from({ length: total }, (_, i) => i + 1).filter((n) => !positions.has(n))
  const notOwned = main.filter((e) => !e.book || !isOwned(e.book))
  const author = info?.author ?? mine[0]?.authors[0]

  return (
    <main className="page" style={{ gap: 20 }}>
      <BackButton label="Back" />
      <header className="stack" style={{ gap: 6 }}>
        <p className="eyebrow">Series collection</p>
        <h1 style={{ fontSize: 32, lineHeight: 1.05 }}>{name}</h1>
        <p className="small muted">
          {author && <Link to={`/author/${encodeURIComponent(author)}`}>{author}</Link>}
          {author && ' · '}
          {mine.length} of {info ? entries.length : total} in your library
        </p>
      </header>

      <div className="grid2">
        <div className="card tight stack" style={{ gap: 6 }}>
          <p className="label">Read</p>
          <p style={{ fontFamily: 'var(--serif)', fontSize: 30 }}>{read} <span className="muted" style={{ fontSize: 18 }}>/ {total}</span></p>
          <Bar pct={(read / total) * 100} />
        </div>
        <div className="card tight stack" style={{ gap: 6 }}>
          <p className="label">Owned</p>
          <p style={{ fontFamily: 'var(--serif)', fontSize: 30 }}>{owned} <span className="muted" style={{ fontSize: 18 }}>/ {total}</span></p>
          <Bar tone="wine" pct={(owned / total) * 100} />
        </div>
      </div>

      {extras.length > 0 && main.length > 0 && (
        <Segmented label="Which books" options={['Main series', 'Everything'] as const} value={mode} onChange={setMode} />
      )}

      <SeriesList entries={list} info={info} />

      {!info && (
        <p className="xs muted">
          We couldn't find this series' full book list online, so only your own books are shown. Check each book's number under Edit details.
        </p>
      )}

      {(notOwned.length > 0 || gaps.length > 0) && (
        <section className="card wine stack" style={{ gap: 8 }}>
          <p className="label" style={{ color: 'inherit', opacity: 0.85 }}>Complete your collection</p>
          {notOwned.length > 0 && (
            <p style={{ fontFamily: 'var(--serif)', fontSize: 19 }}>
              {notOwned.length === 1 ? '1 book' : `${notOwned.length} books`} you don't own: {notOwned.map((e) => e.title).join(', ')}
            </p>
          )}
          {gaps.length > 0 && <p className="small" style={{ opacity: 0.9 }}>No book in your library for number{gaps.length > 1 ? 's' : ''} {gaps.join(', ')}.</p>}
          <Link to="/add" className="btn small" style={{ alignSelf: 'flex-start', background: 'var(--bg)', color: 'var(--wine)', borderColor: 'transparent' }}>Scan or add a book</Link>
        </section>
      )}
    </main>
  )
}
