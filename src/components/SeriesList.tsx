import { useState } from 'react'
import { Link } from 'react-router-dom'
import { isOwned, type Book, type SeriesInfo } from '../db'
import { addMemberToWishlist, type SeriesEntry } from '../lib/series'
import { Cover, Svg, toast } from './ui'

const isMain = (e: SeriesEntry) => e.position != null && Number.isInteger(e.position)

export function splitEntries(entries: SeriesEntry[]) {
  return { main: entries.filter(isMain), extras: entries.filter((e) => !isMain(e)) }
}

/** The next book to read: first main-series book not finished, not being read. */
export function nextEntry(entries: SeriesEntry[]) {
  return entries.find((e) => isMain(e) && !(e.book && (e.book.status === 'Finished' || e.book.readCount > 0 || e.book.status === 'Reading')))
}

export function SeriesList({ entries, info, currentId, compact }: { entries: SeriesEntry[]; info?: SeriesInfo; currentId?: number; compact?: boolean }) {
  const next = nextEntry(entries)
  return (
    <ol className="stack" style={{ listStyle: 'none', margin: 0, padding: 0, gap: compact ? 8 : 10 }}>
      {entries.map((e) => (
        <li key={e.key}>
          <Row entry={e} info={info} isNext={e === next} isCurrent={!!currentId && e.book?.id === currentId} compact={compact} />
        </li>
      ))}
    </ol>
  )
}

function label(e: SeriesEntry, isNext: boolean) {
  const what = e.position == null ? 'Related' : Number.isInteger(e.position) ? `Book ${e.position}` : `Novella ${e.position}`
  const b = e.book
  const note = !b ? 'Not in library'
    : b.status === 'Reading' ? (b.readCount ? 'Rereading now' : 'Reading now')
    : isNext ? 'Next to read'
    : ''
  return [what, note].filter(Boolean).join(' · ')
}

function meta(b: Book) {
  return [b.ownership, b.status, b.rating ? `★ ${b.rating}` : ''].filter(Boolean).join(' · ')
}

function Row({ entry: e, info, isNext, isCurrent, compact }: { entry: SeriesEntry; info?: SeriesInfo; isNext: boolean; isCurrent: boolean; compact?: boolean }) {
  const [adding, setAdding] = useState(false)
  const b = e.book
  const tone = isCurrent ? 'var(--ink)' : isNext ? 'var(--green)' : b?.status === 'Reading' ? 'var(--wine)' : 'var(--muted)'
  const coverW = compact ? 36 : 48
  const body = (
    <>
      <span style={{ opacity: b ? 1 : 0.45 }}>
        <Cover book={b ?? { title: e.title, authors: info?.author ? [info.author] : [] }} width={coverW} to={false} />
      </span>
      <span className="stack" style={{ gap: 3, flex: 1, minWidth: 0 }}>
        <span className="eyebrow" style={{ fontSize: 10, color: tone }}>{isCurrent ? `${label(e, false)} · This book` : label(e, isNext)}</span>
        <span style={{ fontFamily: 'var(--serif)', fontSize: compact ? 16 : 18 }}>{e.title}</span>
        <span className="xs muted">{b ? meta(b) : e.year ? `Published ${e.year}` : ''}</span>
      </span>
    </>
  )
  const style = {
    gap: 12,
    color: 'var(--ink)',
    ...(isNext && b ? { background: 'var(--green-soft)', borderColor: 'var(--green)' } : {}),
    ...(isCurrent ? { borderColor: 'var(--ink)' } : {}),
  }
  if (b) {
    return (
      <Link to={`/book/${b.id}`} className="card tight row" style={style} aria-current={isCurrent ? 'page' : undefined}>
        {body}
        <span className="muted"><Svg i="chevron" size={20} stroke={2} /></span>
      </Link>
    )
  }
  return (
    <div className="card tight row" style={{ ...style, borderStyle: 'dashed' }}>
      {body}
      {e.member && info && (
        <button
          className="btn small"
          disabled={adding}
          onClick={async () => {
            setAdding(true)
            await addMemberToWishlist(e.member!, info)
            toast(`Added "${e.title}" to your wishlist`)
          }}
        >
          {adding ? 'Adding…' : '+ Wishlist'}
        </button>
      )}
    </div>
  )
}

export function seriesCounts(entries: SeriesEntry[]) {
  const { main } = splitEntries(entries)
  const total = Math.max(main.length, ...main.map((e) => e.position ?? 0), 1)
  return {
    total,
    read: main.filter((e) => e.book && (e.book.status === 'Finished' || e.book.readCount > 0)).length,
    owned: main.filter((e) => e.book && isOwned(e.book)).length,
  }
}
