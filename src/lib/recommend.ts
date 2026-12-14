import { isOwned, type Book, type Mood } from '../db'
import { ownedFor } from './format'

export type Where = 'Books I own' | 'My wishlist'
export type Length = 'Any' | 'Short' | 'Medium' | 'Long'
export type SeriesPref = 'Standalone' | 'Either' | 'Series'

export const lengthOf = (pages?: number): Length => (!pages ? 'Any' : pages < 250 ? 'Short' : pages <= 500 ? 'Medium' : 'Long')

export interface Pick {
  book: Book
  score: number
  reasons: string[]
}

/** Returns the next unread instalment of each series the reader has started. */
export function nextInSeries(books: Book[]): Book[] {
  const bySeries = new Map<string, Book[]>()
  for (const b of books) if (b.seriesName) bySeries.set(b.seriesName, [...(bySeries.get(b.seriesName) ?? []), b])
  const out: Book[] = []
  for (const list of bySeries.values()) {
    const sorted = list.sort((a, b) => (a.seriesPosition ?? 0) - (b.seriesPosition ?? 0))
    if (!sorted.some((b) => b.status === 'Finished' || b.readCount > 0)) continue
    const next = sorted.find((b) => b.status !== 'Finished' && b.readCount === 0 && b.status !== 'Reading')
    if (next) out.push(next)
  }
  return out
}

/** Interactive "Help me choose": scores candidates and explains the pick. */
export function chooseNext(
  books: Book[],
  opts: { where: Where; mood: Mood | 'Any'; length: Length; series: SeriesPref },
  pagesPerHour: number,
): Pick[] {
  const pool = books.filter((b) =>
    opts.where === 'Books I own'
      ? isOwned(b) && (b.status === 'Unread' || b.status === 'Want to read' || b.status === 'On hold')
      : b.ownership !== 'Owned' && b.status === 'Want to read',
  )
  const nexts = new Set(nextInSeries(books).map((b) => b.id))
  const favAuthors = new Set(books.filter((b) => (b.rating ?? 0) >= 4.5).flatMap((b) => b.authors))

  return pool
    .map((book) => {
      const reasons: string[] = []
      let score = 0
      if (opts.where === 'Books I own') reasons.push(`On your shelf, unread · ${ownedFor(book.addedAt).toLowerCase()}`)
      else reasons.push('On your wishlist')
      if (opts.mood !== 'Any') {
        if (book.moods.includes(opts.mood)) { score += 4; reasons.push(`Fits your mood: ${opts.mood.toLowerCase()}`) }
      } else score += 1
      if (opts.length !== 'Any') {
        if (lengthOf(book.pages) === opts.length) score += 3
        else if (!book.pages) score += 1
      }
      if (opts.series !== 'Either') {
        const inSeries = !!book.seriesName
        if ((opts.series === 'Series') === inSeries) score += 2
        else score -= 2
      }
      if (nexts.has(book.id)) { score += 3; reasons.push(`Next in ${book.seriesName}, a series you've started`) }
      const fav = book.authors.find((a) => favAuthors.has(a))
      if (fav) { score += 2; reasons.push(`You've rated ${fav} highly before`) }
      if (book.pages) reasons.push(`${book.pages} pages · about ${Math.max(1, Math.round(book.pages / pagesPerHour))} hours at your pace`)
      if (!book.seriesName) reasons.push('A standalone, so no commitment')
      // Older unread books get a nudge: read what you own.
      score += Math.min(2, (Date.now() - new Date(book.addedAt).getTime()) / (365 * 86400000))
      return { book, score, reasons }
    })
    .sort((a, b) => b.score - a.score)
}

/** Pages per hour from logged sessions, with a sensible default. */
export function readingPace(sessions: { seconds: number; fromPage?: number; toPage?: number }[]) {
  const usable = sessions.filter((s) => s.seconds > 120 && s.toPage != null && s.fromPage != null && s.toPage > s.fromPage)
  const pages = usable.reduce((n, s) => n + (s.toPage! - s.fromPage!), 0)
  const hours = usable.reduce((n, s) => n + s.seconds, 0) / 3600
  return hours > 0.5 ? Math.round(pages / hours) : 38
}
