import { useEffect, useRef, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, getSetting, isOwned, setSetting } from '../db'
import { Bar, Pills, Sheet, toast } from '../components/ui'
import { finishedIn, useBooks, useGoal, useSessions } from '../lib/hooks'
import { download, exportJson, importCsv, restoreJson } from '../lib/importexport'
import { loadSampleLibrary } from '../lib/sample'
import { backfillSeries } from '../lib/series'

const MONTHS = ['J', 'F', 'M', 'A', 'M', 'J', 'J', 'A', 'S', 'O', 'N', 'D']
type Theme = 'Automatic' | 'Light' | 'Dark'

export function applyTheme(t: Theme) {
  if (t === 'Automatic') delete document.documentElement.dataset.theme
  else document.documentElement.dataset.theme = t.toLowerCase()
}

export default function Profile() {
  const books = useBooks()
  const sessions = useSessions()
  const goal = useGoal() ?? 24
  const theme = useLiveQuery(() => getSetting<Theme>('theme', 'Automatic'), [])
  const [year, setYear] = useState(new Date().getFullYear())
  const [editGoal, setEditGoal] = useState(false)
  const [install, setInstall] = useState(false)
  const csv = useRef<HTMLInputElement>(null)
  const backup = useRef<HTMLInputElement>(null)
  const { hash } = useLocation()
  useEffect(() => { if (hash === '#import') document.getElementById('import')?.scrollIntoView() }, [hash, books])
  if (!books || !sessions) return null

  const done = finishedIn(books, year)
  const pages = done.reduce((n, b) => n + (b.pages ?? 0), 0)
  const yearSessions = sessions.filter((s) => new Date(s.startedAt).getFullYear() === year)
  const hours = Math.round(yearSessions.reduce((n, s) => n + s.seconds, 0) / 3600)
  const rated = done.filter((b) => b.rating)
  const avg = rated.length ? (rated.reduce((n, b) => n + b.rating!, 0) / rated.length).toFixed(1) : '–'
  const earlier = new Set(books.filter((b) => b.finishedAt && new Date(b.finishedAt).getFullYear() < year).flatMap((b) => b.authors))
  const newAuthors = new Set(done.flatMap((b) => b.authors).filter((a) => !earlier.has(a))).size
  const months = MONTHS.map((l, i) => ({ l, n: done.filter((b) => new Date(b.finishedAt!).getMonth() === i).length }))
  const maxM = Math.max(3, ...months.map((m) => m.n))
  const genreCounts = new Map<string, number>()
  for (const b of done) { const g = b.subjects[0] ?? 'Other'; genreCounts.set(g, (genreCounts.get(g) ?? 0) + 1) }
  const genres = [...genreCounts].sort((a, b) => b[1] - a[1]).slice(0, 5)
  const owned = books.filter(isOwned)
  const ownedRead = owned.filter((b) => b.status === 'Finished' || b.readCount > 0).length
  const years = [...new Set(books.filter((b) => b.finishedAt).map((b) => new Date(b.finishedAt!).getFullYear()).concat(new Date().getFullYear()))].sort((a, b) => b - a)

  const onCsv = async (f?: File) => {
    if (!f) return
    try {
      const r = await importCsv(await f.text())
      toast(`Imported ${r.added} book${r.added === 1 ? '' : 's'}${r.skipped ? `, skipped ${r.skipped} already here` : ''}. Finding their series…`)
      backfillSeries()
    }
    catch (e) { toast((e as Error).message) }
  }
  const onBackup = async (f?: File) => {
    if (!f) return
    if (!confirm('Restoring replaces everything in your library with the backup. Continue?')) return
    try { await restoreJson(await f.text()); toast('Library restored'); backfillSeries() } catch (e) { toast((e as Error).message) }
  }

  return (
    <main className="page" style={{ gap: 22 }}>
      <header className="between" style={{ alignItems: 'flex-end' }}>
        <div>
          <label className="eyebrow">
            <span className="sr">Year</span>
            <select value={year} onChange={(e) => setYear(Number(e.target.value))} style={{ border: 0, background: 'none', color: 'var(--wine)', fontWeight: 600, fontSize: 11, letterSpacing: '.14em', padding: 0 }}>
              {years.map((y) => <option key={y}>{y}</option>)}
            </select>
          </label>
          <h1 style={{ fontSize: 32 }}>Your year in books</h1>
        </div>
      </header>

      <div className="grid3">
        {[[done.length, 'Books finished'], [pages.toLocaleString(), 'Pages read'], [`${hours}h`, 'Time logged'], [`${avg}★`, 'Average rating'], [newAuthors, 'New authors'], [`${ownedRead}/${owned.length}`, 'Owned & read']].map(([v, l]) => (
          <div key={l} className="stat" style={{ padding: '12px 10px' }}><b style={{ fontSize: 24 }}>{v}</b><span style={{ fontSize: 11 }}>{l}</span></div>
        ))}
      </div>

      {year === new Date().getFullYear() && (
        <button className="card green stack" style={{ gap: 8, textAlign: 'left', color: 'var(--green-ink)' }} onClick={() => setEditGoal(true)}>
          <span className="between" style={{ width: '100%' }}><span className="label" style={{ color: 'var(--gold-soft)' }}>Reading goal</span><span className="xs" style={{ opacity: 0.85 }}>Edit</span></span>
          <span style={{ fontFamily: 'var(--serif)', fontSize: 20 }}>{done.length} of {goal} books</span>
          <span style={{ height: 6, borderRadius: 3, background: 'rgba(247,243,234,.2)', overflow: 'hidden' }}><span style={{ display: 'block', height: '100%', width: `${Math.min(100, (done.length / goal) * 100)}%`, background: 'var(--gold-soft)' }} /></span>
        </button>
      )}

      <section className="card stack" style={{ gap: 12 }}>
        <h2 style={{ fontSize: 19 }}>Books finished by month</h2>
        <div role="img" aria-label={`Books finished each month: ${months.map((m) => m.n).join(', ')}`} style={{ display: 'grid', gridTemplateColumns: 'repeat(12, minmax(0, 1fr))', gap: 6, alignItems: 'end', height: 110 }}>
          {months.map((m, i) => (
            <div key={i} className="stack" style={{ alignItems: 'center', gap: 4, justifyContent: 'flex-end', height: '100%' }}>
              <span style={{ fontSize: 10 }} className="muted">{m.n || ''}</span>
              <span style={{ width: '100%', height: Math.max(2, (m.n / maxM) * 72), borderRadius: '4px 4px 0 0', background: m.n ? 'var(--green)' : 'var(--sunk)' }} />
              <span style={{ fontSize: 10 }} className="muted">{m.l}</span>
            </div>
          ))}
        </div>
      </section>

      {genres.length > 0 && (
        <section className="card stack" style={{ gap: 10 }}>
          <h2 style={{ fontSize: 19 }}>Your genres</h2>
          {genres.map(([g, n]) => {
            const pct = Math.round((n / done.length) * 100)
            return (
              <div key={g} className="row small">
                <span style={{ width: 110, flexShrink: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{g}</span>
                <span style={{ flex: 1 }}><Bar pct={pct} /></span>
                <span className="muted" style={{ width: 36, textAlign: 'right' }}>{pct}%</span>
              </div>
            )
          })}
        </section>
      )}

      <section className="stack" id="import">
        <h2 style={{ fontSize: 19 }}>Your data</h2>
        <div className="list">
          <button className="list-row" onClick={() => csv.current?.click()}>
            <span className="stack" style={{ gap: 2 }}><span style={{ fontSize: 14 }}>Import from Goodreads or StoryGraph</span><span className="xs muted">Choose the CSV file from their export</span></span>
          </button>
          <button className="list-row" onClick={async () => download(await exportJson(), `unread-backup-${new Date().toISOString().slice(0, 10)}.json`)}>
            <span className="stack" style={{ gap: 2 }}><span style={{ fontSize: 14 }}>Back up my library</span><span className="xs muted">Downloads a JSON file with everything</span></span>
          </button>
          <button className="list-row" onClick={() => backup.current?.click()}>
            <span className="stack" style={{ gap: 2 }}><span style={{ fontSize: 14 }}>Restore from a backup</span><span className="xs muted">Replaces this device's library</span></span>
          </button>
          {books.length === 0 && (
            <button className="list-row" onClick={() => loadSampleLibrary()}>
              <span className="stack" style={{ gap: 2 }}><span style={{ fontSize: 14 }}>Load a sample library</span><span className="xs muted">15 books to explore with</span></span>
            </button>
          )}
        </div>
        <input ref={csv} type="file" accept=".csv,text/csv" hidden onChange={(e) => { onCsv(e.target.files?.[0]); e.target.value = '' }} />
        <input ref={backup} type="file" accept=".json,application/json" hidden onChange={(e) => { onBackup(e.target.files?.[0]); e.target.value = '' }} />
        <p className="xs muted">Your library lives on this device only. Back it up now and then, and before you clear Safari's website data.</p>
      </section>

      <section className="stack">
        <h2 style={{ fontSize: 19 }}>Settings</h2>
        <div className="card tight stack" style={{ gap: 8 }}>
          <p className="label">Appearance</p>
          <Pills options={['Automatic', 'Light', 'Dark'] as const} value={theme} onChange={(t) => { setSetting('theme', t); applyTheme(t) }} />
        </div>
        <div className="list">
          <button className="list-row" onClick={() => setInstall(true)}>
            <span className="stack" style={{ gap: 2 }}><span style={{ fontSize: 14 }}>Add to Home Screen</span><span className="xs muted">Use Unread like an app, full screen and offline</span></span>
          </button>
          <button className="list-row" style={{ color: 'var(--wine)' }} onClick={async () => {
            if (!confirm('Delete every book, note and session on this device? This cannot be undone unless you have a backup.')) return
            await Promise.all([db.books.clear(), db.copies.clear(), db.sessions.clear(), db.journal.clear(), db.shelves.clear()])
            toast('Library cleared')
          }}>
            <span style={{ fontSize: 14 }}>Delete all my data</span>
          </button>
        </div>
      </section>

      {editGoal && <GoalSheet goal={goal} onClose={() => setEditGoal(false)} />}
      {install && (
        <Sheet label="Add to Home Screen" onClose={() => setInstall(false)}>
          <h2 className="h2" style={{ fontSize: 24 }}>Add Unread to your Home Screen</h2>
          <ol className="stack small" style={{ paddingLeft: 20, margin: 0, lineHeight: 1.5 }}>
            <li>Open this page in Safari on your iPhone.</li>
            <li>Tap the Share button.</li>
            <li>Choose <b>Add to Home Screen</b>, then <b>Add</b>.</li>
          </ol>
          <p className="small muted">It opens full screen and works offline. On Android, use Chrome's menu and choose <b>Install app</b>.</p>
          <button className="btn primary block" onClick={() => setInstall(false)}>Got it</button>
        </Sheet>
      )}
    </main>
  )
}

function GoalSheet({ goal, onClose }: { goal: number; onClose: () => void }) {
  const [v, setV] = useState(goal)
  return (
    <Sheet label="Reading goal" onClose={onClose}>
      <h2 className="h2" style={{ fontSize: 24 }}>{new Date().getFullYear()} reading goal</h2>
      <div className="row" style={{ justifyContent: 'center', gap: 20 }}>
        <button className="btn" style={{ width: 48, padding: 0 }} aria-label="Fewer" onClick={() => setV(Math.max(1, v - 1))}>−</button>
        <span style={{ fontFamily: 'var(--serif)', fontSize: 48, minWidth: 80, textAlign: 'center' }}>{v}</span>
        <button className="btn" style={{ width: 48, padding: 0 }} aria-label="More" onClick={() => setV(v + 1)}>+</button>
      </div>
      <p className="small muted" style={{ textAlign: 'center' }}>books this year</p>
      <button className="btn primary block" onClick={async () => { await setSetting(`goal-${new Date().getFullYear()}`, v); onClose() }}>Save goal</button>
    </Sheet>
  )
}
