import { db, now, type Book, type Ownership, type ReadingStatus } from '../db'
import { coverFromId } from './openlibrary'

/** Minimal RFC 4180 CSV parser (quoted fields, escaped quotes, newlines in quotes). */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = []
  let row: string[] = []
  let field = ''
  let quoted = false
  for (let i = 0; i < text.length; i++) {
    const c = text[i]
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') { field += '"'; i++ }
      else if (c === '"') quoted = false
      else field += c
    } else if (c === '"') quoted = true
    else if (c === ',') { row.push(field); field = '' }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++
      row.push(field); rows.push(row); row = []; field = ''
    } else field += c
  }
  if (field || row.length) { row.push(field); rows.push(row) }
  return rows.filter((r) => r.some((f) => f.trim()))
}

const clean = (s?: string) => (s ?? '').replace(/^="?|"$/g, '').trim()
const toIso = (s?: string) => {
  const v = clean(s)
  if (!v) return undefined
  const d = new Date(v.replace(/\//g, '-'))
  return isNaN(d.getTime()) ? undefined : d.toISOString()
}

/** Imports a Goodreads "Export Library" CSV or a StoryGraph export. Returns how many books were added. */
export async function importCsv(text: string): Promise<{ added: number; skipped: number }> {
  const [header, ...rows] = parseCsv(text)
  const col = (name: string) => header.findIndex((h) => h.trim().toLowerCase() === name.toLowerCase())
  const isStoryGraph = col('Read Status') >= 0
  const ix = {
    title: col('Title'),
    author: isStoryGraph ? col('Authors') : col('Author'),
    isbn13: isStoryGraph ? col('ISBN/UID') : col('ISBN13'),
    rating: isStoryGraph ? col('Star Rating') : col('My Rating'),
    pages: col('Number of Pages'),
    year: col('Original Publication Year') >= 0 ? col('Original Publication Year') : col('Year Published'),
    read: isStoryGraph ? col('Last Date Read') : col('Date Read'),
    added: col('Date Added'),
    shelf: isStoryGraph ? col('Read Status') : col('Exclusive Shelf'),
    owned: isStoryGraph ? col('Owned?') : col('Owned Copies'),
    review: isStoryGraph ? col('Review') : col('My Review'),
    readCount: col('Read Count'),
  }
  if (ix.title < 0) throw new Error('This file has no Title column. Is it a Goodreads or StoryGraph export?')

  const existing = await db.books.toArray()
  const key = (t: string, a: string) => `${t.toLowerCase().replace(/\s*\(.*\)\s*$/, '')}|${a.toLowerCase()}`
  const have = new Set(existing.map((b) => key(b.title, b.authors[0] ?? '')))
  const books: Book[] = []
  let skipped = 0
  for (const r of rows) {
    const rawTitle = clean(r[ix.title])
    if (!rawTitle) continue
    const author = clean(r[ix.author]).split(',')[0]?.trim() ?? ''
    if (have.has(key(rawTitle, author))) { skipped++; continue }
    // Goodreads puts series in the title: "The Way of Kings (The Stormlight Archive, #1)"
    const m = rawTitle.match(/^(.*?)\s*\(([^()]+?),?\s*#(\d+(?:\.\d+)?)\)\s*$/)
    const shelf = clean(r[ix.shelf]).toLowerCase()
    const status: ReadingStatus =
      shelf === 'read' ? 'Finished' : shelf === 'currently-reading' ? 'Reading' : shelf === 'did-not-finish' ? 'Did not finish' : 'Want to read'
    const ownedRaw = clean(r[ix.owned]).toLowerCase()
    const ownership: Ownership = ownedRaw === 'yes' || Number(ownedRaw) > 0 ? 'Owned' : 'Not owned'
    const rating = Number(clean(r[ix.rating])) || undefined
    const isbn = clean(r[ix.isbn13]) || undefined
    books.push({
      title: m ? m[1] : rawTitle,
      seriesName: m?.[2],
      seriesPosition: m ? Number(m[3]) : undefined,
      authors: author ? [author] : [],
      isbn,
      coverUrl: isbn && /^\d{10,13}$/.test(isbn) ? `https://covers.openlibrary.org/b/isbn/${isbn}-M.jpg?default=false` : coverFromId(undefined),
      pages: Number(clean(r[ix.pages])) || undefined,
      year: Number(clean(r[ix.year])) || undefined,
      rating,
      status: status === 'Want to read' && ownership === 'Owned' ? 'Unread' : status,
      ownership,
      finishedAt: status === 'Finished' ? toIso(r[ix.read]) : undefined,
      readCount: status === 'Finished' ? Math.max(1, Number(clean(r[ix.readCount])) || 1) : 0,
      review: clean(r[ix.review]) || undefined,
      subjects: [],
      moods: [],
      addedAt: toIso(r[ix.added]) ?? now(),
      updatedAt: now(),
    })
  }
  await db.books.bulkAdd(books)
  return { added: books.length, skipped }
}

export async function exportJson() {
  const data = {
    app: 'unread',
    version: 1,
    exportedAt: now(),
    books: await db.books.toArray(),
    copies: await db.copies.toArray(),
    sessions: await db.sessions.toArray(),
    journal: await db.journal.toArray(),
    shelves: await db.shelves.toArray(),
  }
  return new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' })
}

export async function restoreJson(text: string) {
  const data = JSON.parse(text)
  if (data.app !== 'unread') throw new Error('Not an Unread backup file.')
  await db.transaction('rw', [db.books, db.copies, db.sessions, db.journal, db.shelves], async () => {
    await Promise.all([db.books.clear(), db.copies.clear(), db.sessions.clear(), db.journal.clear(), db.shelves.clear()])
    await db.books.bulkAdd(data.books)
    await db.copies.bulkAdd(data.copies)
    await db.sessions.bulkAdd(data.sessions)
    await db.journal.bulkAdd(data.journal)
    await db.shelves.bulkAdd(data.shelves)
  })
}

export function download(blob: Blob, name: string) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 1000)
}
