import Dexie, { type EntityTable } from 'dexie'

export const READING_STATUSES = ['Want to read', 'Unread', 'Reading', 'Finished', 'On hold', 'Did not finish'] as const
export type ReadingStatus = (typeof READING_STATUSES)[number]

export const OWNERSHIPS = ['Owned', 'Not owned', 'Wishlist', 'Borrowed', 'Lent out', 'On order', 'Previously owned'] as const
export type Ownership = (typeof OWNERSHIPS)[number]

export const FORMATS = ['Hardcover', 'Paperback', 'Ebook', 'Audiobook'] as const
export type Format = (typeof FORMATS)[number]

export const MOODS = ['Cosy', 'Dark', 'Adventurous', 'Emotional', 'Funny', 'Mysterious', 'Thought-provoking', 'Romantic'] as const
export type Mood = (typeof MOODS)[number]

/** One literary work plus the reader's relationship with it. Copies (editions) live in their own table. */
export interface Book {
  id?: number
  title: string
  authors: string[]
  year?: number
  pages?: number
  subjects: string[]
  moods: Mood[]
  coverUrl?: string
  olKey?: string
  isbn?: string
  seriesName?: string
  seriesPosition?: number
  /** Wikidata id of the series, when known. */
  seriesQid?: string
  /** Set once we've tried to look the series up online, so we don't keep asking. */
  seriesChecked?: boolean

  status: ReadingStatus
  ownership: Ownership
  rating?: number
  currentPage?: number
  startedAt?: string
  finishedAt?: string
  readCount: number
  review?: string
  lentTo?: string
  addedAt: string
  updatedAt: string
}

/** A physical or digital copy the reader has. Several copies share the book's single reading history. */
export interface Copy {
  id?: number
  bookId: number
  format: Format
  publisher?: string
  location?: string
  acquiredAt?: string
  price?: string
  signed?: boolean
}

export interface Session {
  id?: number
  bookId: number
  startedAt: string
  endedAt: string
  seconds: number
  fromPage?: number
  toPage?: number
}

export interface JournalEntry {
  id?: number
  bookId: number
  kind: 'note' | 'quote'
  text: string
  page?: number
  createdAt: string
}

export type ShelfRule = {
  statuses?: ReadingStatus[]
  ownerships?: Ownership[]
  maxPages?: number
  minRating?: number
  subject?: string
}

export interface Shelf {
  id?: number
  name: string
  kind: 'manual' | 'smart'
  rule?: ShelfRule
  bookIds: number[]
  createdAt: string
}

/** A series as published, cached from Wikidata so we can show books the reader doesn't have. */
export interface SeriesMember {
  title: string
  position?: number
  year?: number
  qid: string
}
export interface SeriesInfo {
  name: string
  qid: string
  author?: string
  members: SeriesMember[]
  fetchedAt: string
}

export interface Setting {
  key: string
  value: unknown
}

export const db = new Dexie('unread') as Dexie & {
  books: EntityTable<Book, 'id'>
  copies: EntityTable<Copy, 'id'>
  sessions: EntityTable<Session, 'id'>
  journal: EntityTable<JournalEntry, 'id'>
  shelves: EntityTable<Shelf, 'id'>
  settings: EntityTable<Setting, 'key'>
  series: EntityTable<SeriesInfo, 'name'>
}

db.version(1).stores({
  books: '++id, title, status, ownership, seriesName, isbn, olKey, finishedAt, addedAt, updatedAt',
  copies: '++id, bookId',
  sessions: '++id, bookId, startedAt',
  journal: '++id, bookId, createdAt',
  shelves: '++id, name',
  settings: 'key',
})

db.version(2).stores({
  series: 'name, qid',
})

export const now = () => new Date().toISOString()

export async function getSetting<T>(key: string, fallback: T): Promise<T> {
  const s = await db.settings.get(key)
  return (s?.value as T) ?? fallback
}

export function setSetting(key: string, value: unknown) {
  return db.settings.put({ key, value })
}

export async function updateBook(id: number, changes: Partial<Book>) {
  await db.books.update(id, { ...changes, updatedAt: now() })
}

/** Status changes carry side effects: dates, reread counts, progress. */
export async function setStatus(book: Book, status: ReadingStatus) {
  const changes: Partial<Book> = { status }
  const today = now()
  if (status === 'Reading' && book.status !== 'Reading') {
    if (book.status === 'Finished') {
      changes.currentPage = 0
    }
    changes.startedAt = today
    changes.finishedAt = undefined
  }
  if (status === 'Finished' && book.status !== 'Finished') {
    changes.finishedAt = today
    changes.readCount = (book.readCount ?? 0) + 1
    if (book.pages) changes.currentPage = book.pages
    if (!book.startedAt) changes.startedAt = today
  }
  await updateBook(book.id!, changes)
}

export async function deleteBook(id: number) {
  await db.transaction('rw', [db.books, db.copies, db.sessions, db.journal, db.shelves], async () => {
    await db.books.delete(id)
    await db.copies.where('bookId').equals(id).delete()
    await db.sessions.where('bookId').equals(id).delete()
    await db.journal.where('bookId').equals(id).delete()
    await db.shelves.toCollection().modify((s) => {
      s.bookIds = s.bookIds.filter((b) => b !== id)
    })
  })
}

export function matchesRule(b: Book, r: ShelfRule) {
  if (r.statuses?.length && !r.statuses.includes(b.status)) return false
  if (r.ownerships?.length && !r.ownerships.includes(b.ownership)) return false
  if (r.maxPages && !(b.pages && b.pages <= r.maxPages)) return false
  if (r.minRating && !((b.rating ?? 0) >= r.minRating)) return false
  if (r.subject && !b.subjects.some((s) => s.toLowerCase().includes(r.subject!.toLowerCase()))) return false
  return true
}

export const isOwned = (b: Book) => b.ownership === 'Owned' || b.ownership === 'Lent out'
export const isUnread = (b: Book) => b.status === 'Unread' || b.status === 'Want to read'
