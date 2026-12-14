import { Link } from 'react-router-dom'
import { isOwned, isUnread } from '../db'
import { Bar, Cover, Svg } from '../components/ui'
import { authorLine, greeting, ownedFor, progressPct } from '../lib/format'
import { finishedIn, useBooks, useGoal } from '../lib/hooks'
import { loadSampleLibrary } from '../lib/sample'
import { nextInSeries } from '../lib/recommend'

export default function Home() {
  const books = useBooks()
  const goal = useGoal() ?? 24
  if (!books) return null

  if (books.length === 0) return <Welcome />

  const reading = books.filter((b) => b.status === 'Reading').sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
  const current = reading[0]
  const done = finishedIn(books).length
  const pct = Math.min(100, Math.round((done / goal) * 100))
  const daysLeft = Math.ceil((new Date(new Date().getFullYear() + 1, 0, 1).getTime() - Date.now()) / 86400000)
  const unreadOwned = books.filter((b) => isOwned(b) && isUnread(b)).sort((a, b) => a.addedAt.localeCompare(b.addedAt))
  const next = nextInSeries(books)[0]
  const C = 2 * Math.PI * 30

  return (
    <main className="page">
      <header className="between" style={{ alignItems: 'flex-start' }}>
        <div>
          <p className="eyebrow" style={{ marginBottom: 6 }}>Your reading room</p>
          <h1 className="h1">{greeting()}, reader.</h1>
          <p className="italic muted" style={{ fontSize: 17, marginTop: 6 }}>Another chapter awaits.</p>
        </div>
        <Link to="/add" className="icon-btn" aria-label="Add a book"><Svg i="plus" size={20} stroke={2} /></Link>
      </header>

      {current && (
        <section className="stack" style={{ gap: 12 }}>
          <div className="between">
            <h2 className="h2">Continue reading</h2>
            <Link to="/reading" className="small" style={{ fontWeight: 600 }}>{reading.length > 1 ? `All ${reading.length}` : 'Open'}</Link>
          </div>
          <div className="card row" style={{ gap: 16, alignItems: 'stretch' }}>
            <Cover book={current} width={84} />
            <div className="stack" style={{ gap: 6, flex: 1, minWidth: 0 }}>
              {current.readCount > 0 && <span className="tag" style={{ alignSelf: 'flex-start' }}>Reread #{current.readCount + 1}</span>}
              <p style={{ fontFamily: 'var(--serif)', fontSize: 19, lineHeight: 1.15 }}>{current.title}</p>
              <p className="small muted">{authorLine(current)}</p>
              <Bar pct={progressPct(current)} />
              <p className="xs muted">
                {current.pages ? `Page ${current.currentPage ?? 0} of ${current.pages.toLocaleString()} · ${progressPct(current)}%` : 'Add a page count to track progress'}
              </p>
              <Link to="/reading" className="btn primary small" style={{ alignSelf: 'flex-start', marginTop: 4 }}>Update progress</Link>
            </div>
          </div>
        </section>
      )}

      <Link to="/profile" className="card green row" style={{ gap: 18 }}>
        <svg width="76" height="76" viewBox="0 0 76 76" role="img" aria-label={`${pct}% of goal`}>
          <circle cx="38" cy="38" r="30" fill="none" stroke="rgba(247,243,234,.2)" strokeWidth="8" />
          <circle cx="38" cy="38" r="30" fill="none" stroke="var(--gold-soft)" strokeWidth="8" strokeLinecap="round" strokeDasharray={`${(C * pct) / 100} ${C}`} transform="rotate(-90 38 38)" />
          <text x="38" y="43" textAnchor="middle" fill="currentColor" fontFamily="Newsreader, Georgia, serif" fontSize="18">{pct}%</text>
        </svg>
        <div className="stack" style={{ gap: 4 }}>
          <p className="label" style={{ color: 'var(--gold-soft)' }}>{new Date().getFullYear()} reading goal</p>
          <p style={{ fontFamily: 'var(--serif)', fontSize: 20 }}>{done} of {goal} books</p>
          <p className="small" style={{ opacity: 0.85 }}>{done >= goal ? 'Goal reached. Lovely work.' : `${goal - done} to go · ${daysLeft} days left`}</p>
        </div>
      </Link>

      {next && (
        <section className="stack" style={{ gap: 12 }}>
          <h2 className="h2">Next in your series</h2>
          <Link to={`/series/${encodeURIComponent(next.seriesName!)}`} className="card tight row" style={{ gap: 14, color: 'var(--ink)' }}>
            <Cover book={next} width={48} to={false} />
            <span className="stack" style={{ gap: 3, flex: 1 }}>
              <span className="eyebrow" style={{ fontSize: 10 }}>{next.seriesName} · Book {next.seriesPosition}</span>
              <span style={{ fontFamily: 'var(--serif)', fontSize: 18 }}>{next.title}</span>
              <span className="xs muted">{isOwned(next) ? 'On your shelf, unread' : 'Not owned yet'}{next.pages ? ` · ${next.pages.toLocaleString()} pages` : ''}</span>
            </span>
            <span className="muted"><Svg i="chevron" size={20} stroke={2} /></span>
          </Link>
        </section>
      )}

      {unreadOwned.length > 0 && (
        <section className="stack" style={{ gap: 12 }}>
          <div className="between">
            <h2 className="h2">From your unread shelf</h2>
            <Link to="/library?filter=Unread" className="small" style={{ fontWeight: 600 }}>See all</Link>
          </div>
          <div className="hscroll">
            {unreadOwned.slice(0, 10).map((b) => (
              <div key={b.id} className="stack" style={{ width: 96, flexShrink: 0, gap: 8 }}>
                <Cover book={b} width={96} />
                <span className="xs muted">Owned {ownedFor(b.addedAt).toLowerCase()}</span>
              </div>
            ))}
          </div>
        </section>
      )}

      <Link to="/discover" className="card wine stack" style={{ gap: 6 }}>
        <span className="label" style={{ color: 'inherit', opacity: 0.8 }}>Can't decide?</span>
        <span style={{ fontFamily: 'var(--serif)', fontSize: 22 }}>Help me choose my next read</span>
        <span className="small" style={{ opacity: 0.88 }}>
          Pick a mood and a length. We'll look through the {unreadOwned.length} unread book{unreadOwned.length === 1 ? '' : 's'} you already own first.
        </span>
      </Link>
    </main>
  )
}

function Welcome() {
  return (
    <main className="page">
      <div className="stack" style={{ gap: 8, marginTop: 24 }}>
        <p className="eyebrow">Welcome to Unread</p>
        <h1 className="h1">Your private library and reading companion.</h1>
        <p className="muted" style={{ lineHeight: 1.5 }}>
          Track what you own and what you've read, separately. Follow your series, log your reading and find your next book, starting with the ones already on your shelves.
        </p>
      </div>
      <div className="stack">
        <Link to="/add" className="btn primary block">Add your first book</Link>
        <Link to="/profile#import" className="btn block">Import from Goodreads or StoryGraph</Link>
        <button className="btn block" onClick={() => loadSampleLibrary()}>Try it with a sample library</button>
      </div>
      <p className="xs muted" style={{ textAlign: 'center' }}>Everything is stored on this device. Export a backup from Profile any time.</p>
    </main>
  )
}
