import { useSyncExternalStore } from 'react'
import { db, now, type Book, type SeriesInfo, type SeriesMember } from '../db'

/*
 * Series data. Open Library's search has no series fields, so:
 *  1. Wikidata: series name, book number and the whole published list (best for popular series).
 *  2. Open Library edition records: a free-text "series" line, used when Wikidata has nothing.
 */

const WDQS = 'https://query.wikidata.org/sparql'

const lit = (s: string) => `"${s.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`
const isQidLabel = (s: string) => /^Q\d+$/.test(s)
const qidOf = (uri: string) => uri.split('/').pop()!
const norm = (s: string) =>
  s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/^the\s+/, '').replace(/[^a-z0-9]+/g, ' ').trim()
const surname = (a: string) => norm(a).split(' ').pop() ?? ''
const sameAuthor = (a?: string, b?: string) => !!a && !!b && surname(a) === surname(b)
const num = (s?: string) => {
  const n = s ? parseFloat(s.replace(',', '.')) : NaN
  return Number.isFinite(n) ? n : undefined
}

/** Strip subtitles and Goodreads-style "(Series, #1)" so the title search matches. */
export const cleanTitle = (t: string) => t.replace(/\s*\([^)]*#\s*\d[^)]*\)\s*$/, '').split(/:\s/)[0].trim()

type Row = Record<string, { value: string } | undefined>

async function sparql(query: string, signal?: AbortSignal): Promise<Row[]> {
  const res = await fetch(`${WDQS}?${new URLSearchParams({ query, format: 'json' })}`, { signal, headers: { Accept: 'application/sparql-results+json' } })
  if (res.status === 429) throw new Error('rate-limited')
  if (!res.ok) throw new Error(`Wikidata ${res.status}`)
  return (await res.json()).results.bindings
}

const LABELS = 'SERVICE wikibase:label { bd:serviceParam wikibase:language "en,mul". }'
const search = (term: string, v: string) =>
  `SERVICE wikibase:mwapi { bd:serviceParam wikibase:endpoint "www.wikidata.org"; wikibase:api "EntitySearch"; mwapi:search ${lit(term)}; mwapi:language "en". ${v} wikibase:apiOutputItem mwapi:item. }`

export interface SeriesMatch {
  name: string
  position?: number
  qid?: string
}

/** Finds which series a book belongs to, by its title and author. */
async function wikidataSeriesForBook(title: string, author: string | undefined, signal?: AbortSignal): Promise<SeriesMatch | null> {
  const rows = await sparql(
    `SELECT ?series ?seriesLabel (SAMPLE(?o) AS ?ord) (SAMPLE(?aL) AS ?author) (COUNT(DISTINCT ?m) AS ?n) WHERE {
      ${search(cleanTitle(title), '?book')}
      ?book p:P179 ?st. ?st ps:P179 ?series. OPTIONAL { ?st pq:P1545 ?o }
      OPTIONAL { ?book wdt:P50 ?a. ?a rdfs:label ?aL. FILTER(lang(?aL) = "en" || lang(?aL) = "mul") }
      OPTIONAL { ?m wdt:P179 ?series }
      ${LABELS}
    } GROUP BY ?series ?seriesLabel LIMIT 40`,
    signal,
  )
  const candidates = rows
    .map((r) => ({ qid: qidOf(r.series!.value), name: r.seriesLabel?.value ?? '', ord: num(r.ord?.value), author: r.author?.value, n: Number(r.n?.value ?? 0) }))
    .filter((c) => c.name && !isQidLabel(c.name) && (!author || sameAuthor(author, c.author)))
    // A book in Stormlight is also in the Cosmere: prefer the series that numbers it, then the smallest.
    .sort((a, b) => Number(b.ord != null) - Number(a.ord != null) || a.n - b.n)
  const best = candidates[0]
  return best ? { name: best.name, position: best.ord, qid: best.qid } : null
}

/** Finds a series by name (for series typed in by hand or imported from Goodreads). */
async function wikidataSeriesByName(name: string, author: string | undefined, signal?: AbortSignal): Promise<SeriesMatch | null> {
  const rows = await sparql(
    `SELECT ?s ?sLabel (SAMPLE(?aL) AS ?author) WHERE {
      ${search(name, '?s')}
      ?m wdt:P179 ?s. OPTIONAL { ?m wdt:P50 ?a. ?a rdfs:label ?aL. FILTER(lang(?aL) = "en" || lang(?aL) = "mul") }
      ${LABELS}
    } GROUP BY ?s ?sLabel LIMIT 10`,
    signal,
  )
  const hit = rows
    .map((r) => ({ qid: qidOf(r.s!.value), name: r.sLabel?.value ?? '', author: r.author?.value }))
    .filter((c) => !isQidLabel(c.name) && (!author || sameAuthor(author, c.author)))
    .sort((a, b) => Number(norm(b.name) === norm(name)) - Number(norm(a.name) === norm(name)))[0]
  return hit ? { name: hit.name, qid: hit.qid } : null
}

/** Every book in a series, in order. Items with neither a number nor a date are usually editions, not books. */
async function wikidataMembers(qid: string, signal?: AbortSignal): Promise<{ members: SeriesMember[]; author?: string }> {
  const rows = await sparql(
    `SELECT ?book ?bookLabel (SAMPLE(?o) AS ?ord) (MIN(?d) AS ?date) (SAMPLE(?aL) AS ?author) WHERE {
      ?book p:P179 ?st. ?st ps:P179 wd:${qid}. OPTIONAL { ?st pq:P1545 ?o } OPTIONAL { ?book wdt:P577 ?d }
      OPTIONAL { ?book wdt:P50 ?a. ?a rdfs:label ?aL. FILTER(lang(?aL) = "en" || lang(?aL) = "mul") }
      ${LABELS}
    } GROUP BY ?book ?bookLabel`,
    signal,
  )
  const members = rows
    .map((r) => ({ qid: qidOf(r.book!.value), title: r.bookLabel?.value ?? '', position: num(r.ord?.value), year: r.date ? new Date(r.date.value).getUTCFullYear() : undefined }))
    .filter((m) => m.title && !isQidLabel(m.title) && (m.position != null || m.year != null))
    .sort((a, b) => (a.position ?? 1e6) - (b.position ?? 1e6) || (a.year ?? 1e4) - (b.year ?? 1e4))
  return { members, author: rows.find((r) => r.author)?.author?.value }
}

/** Fallback: Open Library edition records carry lines like "The Stormlight Archive #1" or "Thursday Murder Club, 1". */
async function openLibrarySeries(olKey: string, signal?: AbortSignal): Promise<SeriesMatch | null> {
  const res = await fetch(`https://openlibrary.org${olKey}/editions.json?limit=100`, { signal })
  if (!res.ok) return null
  const { entries = [] } = (await res.json()) as { entries?: { series?: string[]; languages?: { key: string }[] }[] }
  const english = entries.filter((e) => !e.languages || e.languages.some((l) => l.key === '/languages/eng'))
  const counts = new Map<string, { name: string; n: number; pos: Map<number, number> }>()
  for (const e of english) {
    for (const line of e.series ?? []) {
      const m = line.match(/^(.*?)(?:\s*[,;:#(]|\s+(?:bk|book|vol|volume|no|nr|n°|part)\.?)\s*#?\s*(\d+(?:\.\d+)?)\s*\)?\s*$/i)
      const name = (m ? m[1] : line).replace(/[\s,;:.]+$/, '').trim()
      if (!name || name.length > 80) continue
      const key = norm(name)
      const c = counts.get(key) ?? { name, n: 0, pos: new Map() }
      c.n++
      if (m) c.pos.set(Number(m[2]), (c.pos.get(Number(m[2])) ?? 0) + 1)
      counts.set(key, c)
    }
  }
  const best = [...counts.values()].sort((a, b) => b.n - a.n)[0]
  if (!best) return null
  const position = [...best.pos].sort((a, b) => b[1] - a[1])[0]?.[0]
  return { name: best.name, position }
}

export async function cacheMembers(match: SeriesMatch, signal?: AbortSignal) {
  if (!match.qid) return
  const existing = await db.series.get(match.name)
  if (existing && Date.now() - new Date(existing.fetchedAt).getTime() < 30 * 86400000) return
  const { members, author } = await wikidataMembers(match.qid, signal)
  if (members.length) await db.series.put({ name: match.name, qid: match.qid, author, members, fetchedAt: now() } satisfies SeriesInfo)
}

/** Best guess at a book's series, for prefilling the Add screen. */
export async function lookupSeries(b: { title: string; authors: string[]; olKey?: string; isbn?: string }, signal?: AbortSignal): Promise<SeriesMatch | null> {
  let wdError: unknown
  try {
    const wd = await wikidataSeriesForBook(b.title, b.authors[0], signal)
    if (wd) return wd
  } catch (e) {
    if ((e as Error).name === 'AbortError') throw e
    wdError = e
  }
  try {
    // Imported and hand-entered books have no Open Library id yet: find the work by ISBN, else title and author.
    let olKey = b.olKey
    if (!olKey) {
      const { searchBooks } = await import('./openlibrary')
      const isbn = b.isbn
      const hits = (isbn ? await searchBooks(isbn, signal) : []).concat(isbn ? [] : await searchBooks(`${cleanTitle(b.title)} ${b.authors[0] ?? ''}`, signal))
      olKey = hits.find((h) => norm(cleanTitle(h.title)) === norm(cleanTitle(b.title)))?.olKey ?? (isbn ? hits[0]?.olKey : undefined)
    }
    const ol = olKey ? await openLibrarySeries(olKey, signal) : null
    if (ol || !wdError) return ol
  } catch (e) {
    if ((e as Error).name === 'AbortError') throw e
  }
  // Both sources failed (offline, rate-limited…): say so, so the book is retried later rather than marked done.
  throw wdError
}

/** Fills in a book's series (and caches the whole series) if we can find it. Never overwrites what the reader typed. */
export async function enrichBook(book: Book, signal?: AbortSignal) {
  let match: SeriesMatch | null = null
  if (book.seriesName) {
    match = await wikidataSeriesForBook(book.title, book.authors[0], signal)
    if (!match || norm(match.name) !== norm(book.seriesName)) {
      const byName = await wikidataSeriesByName(book.seriesName, book.authors[0], signal)
      match = byName ? { ...byName, position: match && norm(match.name) === norm(byName.name) ? match.position : undefined } : null
    }
    // Keep the reader's own name for the series so their grouping doesn't change under them.
    if (match) match = { ...match, name: book.seriesName }
  } else {
    match = await lookupSeries(book, signal)
  }
  const changes: Partial<Book> = { seriesChecked: true }
  if (match) {
    if (!book.seriesName) changes.seriesName = match.name
    if (book.seriesPosition == null && match.position != null) changes.seriesPosition = match.position
    if (match.qid) changes.seriesQid = match.qid
  }
  await db.books.update(book.id!, changes)
  if (match?.qid) await cacheMembers(match, signal).catch(() => {})
  return match
}

/* ---- Background backfill, with progress the UI can show ---- */

type Progress = { running: boolean; done: number; total: number; found: number }
let progress: Progress = { running: false, done: 0, total: 0, found: 0 }
const listeners = new Set<() => void>()
const emit = (p: Partial<Progress>) => {
  progress = { ...progress, ...p }
  listeners.forEach((l) => l())
}
export const useSeriesProgress = () =>
  useSyncExternalStore(
    (l) => (listeners.add(l), () => listeners.delete(l)),
    () => progress,
  )

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

/** Looks up series for every book not yet checked, one at a time so we're polite to Wikidata. */
export async function backfillSeries(opts: { recheck?: boolean } = {}) {
  if (progress.running || !navigator.onLine) return
  if (opts.recheck) await db.books.toCollection().modify((b) => { if (!b.seriesQid) b.seriesChecked = false })
  const todo = await db.books.filter((b) => !b.seriesChecked).toArray()
  if (!todo.length) return
  emit({ running: true, done: 0, total: todo.length, found: 0 })
  let found = 0
  for (const [i, b] of todo.entries()) {
    try {
      const m = await enrichBook(b)
      if (m) found++
    } catch (e) {
      if ((e as Error).message === 'rate-limited') { await sleep(30000); continue }
      // Offline or a server error: leave it unchecked and try again next time.
      if (!navigator.onLine) break
    }
    emit({ done: i + 1, found })
    await sleep(400)
  }
  emit({ running: false })
}

/* ---- Merging the published series with the reader's books ---- */

export interface SeriesEntry {
  key: string
  title: string
  position?: number
  year?: number
  book?: Book
  member?: SeriesMember
}

/** The published list (if we have it) with the reader's own copies matched in; their books not on the list come too. */
export function mergeSeries(books: Book[], info?: SeriesInfo): SeriesEntry[] {
  const left = [...books]
  const entries: SeriesEntry[] = (info?.members ?? []).map((m) => {
    const i = left.findIndex((b) => norm(cleanTitle(b.title)) === norm(m.title))
    const j = i >= 0 ? i : left.findIndex((b) => m.position != null && b.seriesPosition === m.position)
    const book = j >= 0 ? left.splice(j, 1)[0] : undefined
    return { key: m.qid, title: book?.title ?? m.title, position: m.position ?? book?.seriesPosition, year: m.year, book, member: m }
  })
  for (const b of left) entries.push({ key: `b${b.id}`, title: b.title, position: b.seriesPosition, year: b.year, book: b })
  return entries.sort((a, b) => (a.position ?? 1e6) - (b.position ?? 1e6) || (a.year ?? 1e4) - (b.year ?? 1e4))
}

/** Adds a book from the series that the reader doesn't have yet to their wishlist, with Open Library details when we can get them. */
export async function addMemberToWishlist(m: SeriesMember, info: Pick<SeriesInfo, 'name' | 'qid' | 'author'>) {
  const { searchBooks, resultToBook } = await import('./openlibrary')
  const hits = await searchBooks(`${m.title} ${info.author ?? ''}`.trim()).catch(() => [])
  const hit = hits.find((h) => norm(cleanTitle(h.title)) === norm(m.title)) ?? hits[0]
  const base = hit ? resultToBook(hit) : { title: m.title, authors: info.author ? [info.author] : [], year: m.year, subjects: [], moods: [] }
  const id = await db.books.add({
    ...base,
    title: m.title,
    seriesName: info.name,
    seriesPosition: m.position,
    seriesQid: info.qid,
    seriesChecked: true,
    status: 'Want to read',
    ownership: 'Wishlist',
    readCount: 0,
    addedAt: now(),
    updatedAt: now(),
  })
  return id as number
}
