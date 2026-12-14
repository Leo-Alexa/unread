import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { isOwned } from '../db'
import { BackButton, Bar, BookRow, Segmented } from '../components/ui'
import { useBooks } from '../lib/hooks'

export default function SeriesPage() {
  const name = decodeURIComponent(useParams().name ?? '')
  const books = useBooks()
  const [mode, setMode] = useState<'Main series' | 'Everything'>('Main series')
  if (!books) return null

  const all = books.filter((b) => b.seriesName === name).sort((a, b) => (a.seriesPosition ?? 999) - (b.seriesPosition ?? 999))
  const main = all.filter((b) => b.seriesPosition == null || Number.isInteger(b.seriesPosition))
  const hasExtras = all.length > main.length
  const list = mode === 'Main series' ? main : all
  const known = Math.max(main.length, ...main.map((b) => b.seriesPosition ?? 0))
  const read = main.filter((b) => b.status === 'Finished' || b.readCount > 0).length
  const owned = main.filter(isOwned).length
  const positions = new Set(main.map((b) => b.seriesPosition))
  const gaps = Array.from({ length: known }, (_, i) => i + 1).filter((n) => !positions.has(n))
  const next = main.find((b) => b.status !== 'Finished' && b.readCount === 0 && b.status !== 'Reading')
  const missingOwned = main.filter((b) => !isOwned(b))

  return (
    <main className="page" style={{ gap: 20 }}>
      <BackButton label="Back" />
      <header className="stack" style={{ gap: 6 }}>
        <p className="eyebrow">Series collection</p>
        <h1 style={{ fontSize: 32, lineHeight: 1.05 }}>{name}</h1>
        <p className="small muted">{all[0]?.authors[0]} · {all.length} book{all.length === 1 ? '' : 's'} in your library</p>
      </header>

      <div className="grid2">
        <div className="card tight stack" style={{ gap: 6 }}>
          <p className="label">Read</p>
          <p style={{ fontFamily: 'var(--serif)', fontSize: 30 }}>{read} <span className="muted" style={{ fontSize: 18 }}>/ {known}</span></p>
          <Bar pct={(read / known) * 100} />
        </div>
        <div className="card tight stack" style={{ gap: 6 }}>
          <p className="label">Owned</p>
          <p style={{ fontFamily: 'var(--serif)', fontSize: 30 }}>{owned} <span className="muted" style={{ fontSize: 18 }}>/ {known}</span></p>
          <Bar tone="wine" pct={(owned / known) * 100} />
        </div>
      </div>

      {hasExtras && <Segmented label="Reading order" options={['Main series', 'Everything'] as const} value={mode} onChange={setMode} />}

      <ol className="stack" style={{ listStyle: 'none', margin: 0, padding: 0 }}>
        {list.map((b) => {
          const isNext = b.id === next?.id
          const reading = b.status === 'Reading'
          const extra = b.seriesPosition != null && !Number.isInteger(b.seriesPosition)
          const label = `${extra ? 'Novella' : 'Book'} ${b.seriesPosition ?? '?'}${reading ? (b.readCount ? ' · Rereading now' : ' · Reading now') : isNext ? ' · Next to read' : !isOwned(b) ? ' · Not owned' : ''}`
          return (
            <li key={b.id}>
              <BookRow
                book={b}
                highlight={isNext}
                tag={<span className="eyebrow" style={{ fontSize: 10, color: isNext ? 'var(--green)' : reading ? 'var(--wine)' : 'var(--muted)' }}>{label}</span>}
                meta={`${b.ownership} · ${b.status}${b.rating ? ` · ★ ${b.rating}` : ''}`}
              />
            </li>
          )
        })}
      </ol>

      {(missingOwned.length > 0 || gaps.length > 0) && (
        <section className="card wine stack" style={{ gap: 8 }}>
          <p className="label" style={{ color: 'inherit', opacity: 0.85 }}>Complete your collection</p>
          {missingOwned.length > 0 && <p style={{ fontFamily: 'var(--serif)', fontSize: 19 }}>Not owned yet: {missingOwned.map((b) => b.title).join(', ')}</p>}
          {gaps.length > 0 && <p className="small" style={{ opacity: 0.9 }}>No book in your library for number{gaps.length > 1 ? 's' : ''} {gaps.join(', ')}.</p>}
          <Link to="/add" className="btn small" style={{ alignSelf: 'flex-start', background: 'var(--bg)', color: 'var(--wine)', borderColor: 'transparent' }}>Scan or add a book</Link>
        </section>
      )}
    </main>
  )
}
