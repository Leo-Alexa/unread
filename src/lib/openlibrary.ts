import type { Book, Mood } from '../db'
import { inferMoods } from './moods'

export interface SearchResult {
  olKey: string
  title: string
  authors: string[]
  year?: number
  pages?: number
  coverUrl?: string
  isbn?: string
  subjects: string[]
  moods: Mood[]
}

const FIELDS = 'key,title,author_name,first_publish_year,number_of_pages_median,cover_i,isbn,subject'

interface OLDoc {
  key: string
  title: string
  author_name?: string[]
  first_publish_year?: number
  number_of_pages_median?: number
  cover_i?: number
  isbn?: string[]
  subject?: string[]
}

export const coverFromId = (id?: number, size: 'S' | 'M' | 'L' = 'M') =>
  id ? `https://covers.openlibrary.org/b/id/${id}-${size}.jpg` : undefined

function toResult(d: OLDoc, isbn?: string): SearchResult {
  const subjects = (d.subject ?? []).slice(0, 30)
  return {
    olKey: d.key,
    title: d.title,
    authors: d.author_name ?? [],
    year: d.first_publish_year,
    pages: d.number_of_pages_median,
    coverUrl: isbn ? `https://covers.openlibrary.org/b/isbn/${isbn}-M.jpg?default=false` : coverFromId(d.cover_i),
    isbn: isbn ?? d.isbn?.find((i) => i.length === 13) ?? d.isbn?.[0],
    subjects,
    moods: inferMoods(subjects),
  }
}

export const looksLikeIsbn = (q: string) => /^(97[89])?\d{9}[\dXx]$/.test(q.replace(/[-\s]/g, ''))

export async function searchBooks(query: string, signal?: AbortSignal): Promise<SearchResult[]> {
  const q = query.trim()
  if (!q) return []
  const isbn = looksLikeIsbn(q) ? q.replace(/[-\s]/g, '') : undefined
  const params = new URLSearchParams({ fields: FIELDS, limit: '20' })
  if (isbn) params.set('isbn', isbn)
  else params.set('q', q)
  const res = await fetch(`https://openlibrary.org/search.json?${params}`, { signal })
  if (!res.ok) throw new Error(`Open Library returned ${res.status}`)
  const data = (await res.json()) as { docs: OLDoc[] }
  return data.docs.map((d) => toResult(d, isbn))
}

export async function lookupIsbn(isbn: string, signal?: AbortSignal) {
  const results = await searchBooks(isbn, signal)
  return results[0]
}

/** Books from a subject, used for "Something new" recommendations. */
export async function booksForSubject(subject: string, signal?: AbortSignal): Promise<SearchResult[]> {
  const slug = subject.toLowerCase().replace(/[^a-z0-9]+/g, '_')
  const res = await fetch(`https://openlibrary.org/subjects/${slug}.json?limit=30`, { signal })
  if (!res.ok) return []
  const data = (await res.json()) as {
    works: { key: string; title: string; authors: { name: string }[]; first_publish_year?: number; cover_id?: number; subject?: string[] }[]
  }
  return data.works.map((w) => {
    const subjects = w.subject ?? [subject]
    return {
      olKey: w.key,
      title: w.title,
      authors: w.authors.map((a) => a.name),
      year: w.first_publish_year,
      coverUrl: coverFromId(w.cover_id),
      subjects,
      moods: inferMoods(subjects),
    }
  })
}

export function resultToBook(r: SearchResult): Omit<Book, 'status' | 'ownership' | 'addedAt' | 'updatedAt' | 'readCount'> {
  return {
    title: r.title,
    authors: r.authors,
    year: r.year,
    pages: r.pages,
    subjects: r.subjects,
    moods: r.moods,
    coverUrl: r.coverUrl,
    olKey: r.olKey,
    isbn: r.isbn,
  }
}
