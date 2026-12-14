import type { Book } from '../db'

const PALETTE = ['#2E4A5C', '#6E3B2E', '#8A5A2B', '#3D3A5C', '#2F4A3A', '#3A2B2B', '#7A2E3A', '#5A4A2A', '#3F5E66', '#4C5B3A', '#A0632E', '#6B2D2D']

export function coverColor(title: string) {
  let h = 0
  for (const c of title) h = (h * 31 + c.charCodeAt(0)) >>> 0
  return PALETTE[h % PALETTE.length]
}

export const authorLine = (b: Pick<Book, 'authors'>) => b.authors.join(', ') || 'Unknown author'

export const surname = (b: Pick<Book, 'authors'>) => (b.authors[0] ?? '').split(' ').pop()?.toUpperCase() ?? ''

export const progressPct = (b: Book) => (b.pages && b.currentPage ? Math.min(100, Math.round((b.currentPage / b.pages) * 100)) : 0)

export function fmtDate(iso?: string) {
  if (!iso) return ''
  return new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
}

export function daysBetween(a?: string, b?: string) {
  if (!a || !b) return undefined
  return Math.max(1, Math.round((new Date(b).getTime() - new Date(a).getTime()) / 86400000))
}

export function monthsSince(iso: string) {
  return Math.floor((Date.now() - new Date(iso).getTime()) / (30.44 * 86400000))
}

export function ownedFor(iso: string) {
  const m = monthsSince(iso)
  if (m < 1) return 'Added recently'
  if (m < 24) return `${m} month${m === 1 ? '' : 's'}`
  return `${Math.floor(m / 12)} years`
}

export function statusLabel(b: Book) {
  if (b.status === 'Reading') return `${b.readCount > 0 ? 'Rereading' : 'Reading'} · ${progressPct(b)}%`
  if (b.status === 'Finished') return `✓ Finished${b.rating ? ` · ★${b.rating}` : ''}`
  return b.status
}

export function greeting() {
  const h = new Date().getHours()
  return h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening'
}
