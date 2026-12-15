import { backfillSeries } from './series'
import { db, now, type Book, type Copy, type Format, type Ownership, type ReadingStatus, type Mood } from '../db'

type S = [string, string, number, number, ReadingStatus, Ownership, Format | null, number | undefined, string | undefined, number | undefined, Mood[], string[]]

// title, author, year, pages, status, ownership, format, rating, series, position, moods, subjects
const SAMPLE: S[] = [
  ['The Way of Kings', 'Brandon Sanderson', 2010, 1007, 'Reading', 'Owned', 'Hardcover', 4.5, 'The Stormlight Archive', 1, ['Adventurous'], ['Fantasy', 'Epic fantasy']],
  ['Words of Radiance', 'Brandon Sanderson', 2014, 1087, 'Finished', 'Owned', 'Hardcover', 5, 'The Stormlight Archive', 2, ['Adventurous'], ['Fantasy']],
  ['Oathbringer', 'Brandon Sanderson', 2017, 1243, 'Unread', 'Owned', 'Hardcover', undefined, 'The Stormlight Archive', 3, ['Adventurous'], ['Fantasy']],
  ['Rhythm of War', 'Brandon Sanderson', 2020, 1232, 'Unread', 'Owned', 'Hardcover', undefined, 'The Stormlight Archive', 4, ['Adventurous'], ['Fantasy']],
  ['Wind and Truth', 'Brandon Sanderson', 2024, 1344, 'Want to read', 'Wishlist', null, undefined, 'The Stormlight Archive', 5, ['Adventurous'], ['Fantasy']],
  ['The Final Empire', 'Brandon Sanderson', 2006, 672, 'Finished', 'Owned', 'Paperback', 4.5, 'Mistborn', 1, ['Adventurous', 'Dark'], ['Fantasy', 'Heist']],
  ['Piranesi', 'Susanna Clarke', 2020, 245, 'Unread', 'Owned', 'Paperback', undefined, undefined, undefined, ['Mysterious'], ['Fantasy', 'Labyrinth']],
  ['Dune', 'Frank Herbert', 1965, 617, 'Unread', 'Owned', 'Paperback', undefined, 'Dune', 1, ['Thought-provoking', 'Adventurous'], ['Science fiction']],
  ['The Name of the Wind', 'Patrick Rothfuss', 2007, 662, 'Unread', 'Owned', 'Hardcover', undefined, 'The Kingkiller Chronicle', 1, ['Adventurous'], ['Fantasy']],
  ['The Blade Itself', 'Joe Abercrombie', 2006, 515, 'Unread', 'Owned', 'Paperback', undefined, 'The First Law', 1, ['Dark'], ['Fantasy', 'Grimdark']],
  ['The Lies of Locke Lamora', 'Scott Lynch', 2006, 499, 'Reading', 'Owned', 'Ebook', undefined, 'Gentleman Bastard', 1, ['Adventurous', 'Funny'], ['Fantasy', 'Heist']],
  ['The Hobbit', 'J.R.R. Tolkien', 1937, 310, 'Finished', 'Owned', 'Hardcover', 5, undefined, undefined, ['Adventurous', 'Cosy'], ['Fantasy']],
  ['The Fellowship of the Ring', 'J.R.R. Tolkien', 1954, 423, 'Finished', 'Owned', 'Paperback', 4.5, 'The Lord of the Rings', 1, ['Adventurous'], ['Fantasy']],
  ['Project Hail Mary', 'Andy Weir', 2021, 476, 'Finished', 'Borrowed', null, 5, undefined, undefined, ['Funny', 'Thought-provoking'], ['Science fiction']],
  ['The House in the Cerulean Sea', 'TJ Klune', 2020, 394, 'Want to read', 'Wishlist', null, undefined, undefined, undefined, ['Cosy'], ['Fantasy', 'Found family']],
]

export async function loadSampleLibrary() {
  const t = Date.now()
  const day = 86400000
  await db.transaction('rw', [db.books, db.copies, db.shelves], async () => {
    for (const [i, [title, author, year, pages, status, ownership, format, rating, seriesName, seriesPosition, moods, subjects]] of SAMPLE.entries()) {
      const added = new Date(t - (i * 37 + 20) * day).toISOString()
      const finished = status === 'Finished' ? new Date(t - (i * 23 + 5) * day).toISOString() : undefined
      const book: Book = {
        title, authors: [author], year, pages, status, ownership, rating, seriesName, seriesPosition, moods, subjects,
        readCount: status === 'Finished' || title === 'The Way of Kings' ? 1 : 0,
        currentPage: title === 'The Way of Kings' ? 412 : title === 'The Lies of Locke Lamora' ? 90 : status === 'Finished' ? pages : undefined,
        startedAt: finished ? new Date(new Date(finished).getTime() - 16 * day).toISOString() : status === 'Reading' ? new Date(t - 20 * day).toISOString() : undefined,
        finishedAt: finished,
        addedAt: added,
        updatedAt: now(),
      }
      const id = await db.books.add(book)
      if (format) await db.copies.add({ bookId: id as number, format, acquiredAt: added } satisfies Copy)
    }
    await db.shelves.bulkAdd([
      { name: 'Quick unread reads', kind: 'smart', rule: { statuses: ['Unread', 'Want to read'], ownerships: ['Owned'], maxPages: 400 }, bookIds: [], createdAt: now() },
      { name: 'Four stars and up', kind: 'smart', rule: { minRating: 4 }, bookIds: [], createdAt: now() },
      { name: 'Lent out', kind: 'smart', rule: { ownerships: ['Lent out'] }, bookIds: [], createdAt: now() },
    ])
  })
  backfillSeries()
}
