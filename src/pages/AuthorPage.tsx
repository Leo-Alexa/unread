import { Link, useParams } from 'react-router-dom'
import { isOwned } from '../db'
import { BackButton, Cover } from '../components/ui'
import { SeriesList, seriesCounts } from '../components/SeriesList'
import { statusLabel } from '../lib/format'
import { useAllSeriesInfo, useBooks } from '../lib/hooks'
import { mergeSeries } from '../lib/series'

export default function AuthorPage() {
  const name = decodeURIComponent(useParams().name ?? '')
  const books = useBooks()
  const allSeries = useAllSeriesInfo()
  if (!books || !allSeries) return null

  const mine = books.filter((b) => b.authors.includes(name))
  const read = mine.filter((b) => b.status === 'Finished' || b.readCount > 0).length
  const owned = mine.filter(isOwned).length
  const rated = mine.filter((b) => b.rating)
  const avg = rated.length ? (rated.reduce((n, b) => n + b.rating!, 0) / rated.length).toFixed(1) : undefined
  const seriesNames = [...new Set(mine.map((b) => b.seriesName).filter(Boolean) as string[])].sort()
  const standalone = mine.filter((b) => !b.seriesName).sort((a, b) => (a.year ?? 0) - (b.year ?? 0))

  return (
    <main className="page" style={{ gap: 22 }}>
      <BackButton />
      <header className="stack" style={{ gap: 6 }}>
        <p className="eyebrow">Author</p>
        <h1 style={{ fontSize: 32, lineHeight: 1.05 }}>{name}</h1>
        <p className="small muted">{mine.length} book{mine.length === 1 ? '' : 's'} in your library{seriesNames.length ? ` · ${seriesNames.length} series` : ''}</p>
      </header>

      <div className="grid3">
        <div className="stat"><b>{read}</b><span>Read</span></div>
        <div className="stat"><b>{owned}</b><span>Owned</span></div>
        <div className="stat"><b>{avg ? `${avg}★` : '–'}</b><span>Your average</span></div>
      </div>

      {seriesNames.map((s) => {
        const info = allSeries.find((i) => i.name === s)
        const entries = mergeSeries(mine.filter((b) => b.seriesName === s), info)
        const c = seriesCounts(entries)
        return (
          <section key={s} className="stack">
            <div className="between">
              <h2 style={{ fontSize: 20 }}>{s}</h2>
              <Link to={`/series/${encodeURIComponent(s)}`} className="small" style={{ fontWeight: 600 }}>Read {c.read}/{c.total} ›</Link>
            </div>
            <SeriesList entries={entries} info={info} compact />
          </section>
        )
      })}

      {standalone.length > 0 && (
        <section className="stack">
          <h2 style={{ fontSize: 20 }}>{seriesNames.length ? 'Other books' : 'Books'}</h2>
          <div className="cover-grid">
            {standalone.map((b) => (
              <Link key={b.id} to={`/book/${b.id}`} className="stack" style={{ gap: 6, color: 'var(--ink)', minWidth: 0 }}>
                <Cover book={b} width="fill" to={false} />
                <span style={{ fontSize: 11, fontWeight: 600, color: b.status === 'Finished' ? 'var(--green)' : b.status === 'Reading' ? 'var(--wine)' : 'var(--muted)' }}>{statusLabel(b)}</span>
                <span className="muted" style={{ fontSize: 11, marginTop: -4 }}>{b.ownership}</span>
              </Link>
            ))}
          </div>
        </section>
      )}

      <Link to={`/add?q=${encodeURIComponent(name)}`} className="btn">Find more books by {name}</Link>
    </main>
  )
}
