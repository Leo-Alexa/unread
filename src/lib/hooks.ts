import { useLiveQuery } from 'dexie-react-hooks'
import { db, getSetting } from '../db'

export const useBooks = () => useLiveQuery(() => db.books.toArray(), [])
export const useSessions = () => useLiveQuery(() => db.sessions.toArray(), [])
export const useSeriesInfo = (name?: string) => useLiveQuery(() => (name ? db.series.get(name) : undefined), [name])
export const useAllSeriesInfo = () => useLiveQuery(() => db.series.toArray(), [])
export const useGoal = () => useLiveQuery(() => getSetting<number>(`goal-${new Date().getFullYear()}`, 24), [])

/** Books finished in a given year, counting rereads by finish date. */
export function finishedIn<T extends { finishedAt?: string }>(books: T[], year = new Date().getFullYear()) {
  return books.filter((b) => b.finishedAt && new Date(b.finishedAt).getFullYear() === year)
}
