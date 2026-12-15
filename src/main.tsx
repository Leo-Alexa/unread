import { StrictMode, lazy, Suspense } from 'react'
import { createRoot } from 'react-dom/client'
import { createBrowserRouter, Outlet, RouterProvider, ScrollRestoration } from 'react-router-dom'
import './styles.css'
import { TabBar, Toaster } from './components/ui'
import Home from './pages/Home'
import Library from './pages/Library'
import BookPage from './pages/BookPage'
import SeriesPage from './pages/SeriesPage'
import AuthorPage from './pages/AuthorPage'
import Reading from './pages/Reading'
import Discover from './pages/Discover'
import Profile, { applyTheme } from './pages/Profile'
import { getSetting } from './db'
import { backfillSeries } from './lib/series'

const AddBook = lazy(() => import('./pages/AddBook'))

function Layout() {
  return (
    <div className="app">
      <Outlet />
      <TabBar />
      <Toaster />
      <ScrollRestoration />
    </div>
  )
}

const router = createBrowserRouter([
  {
    element: <Layout />,
    children: [
      { path: '/', element: <Home /> },
      { path: '/library', element: <Library /> },
      { path: '/book/:id', element: <BookPage /> },
      { path: '/series/:name', element: <SeriesPage /> },
      { path: '/author/:name', element: <AuthorPage /> },
      { path: '/reading', element: <Reading /> },
      { path: '/discover', element: <Discover /> },
      { path: '/profile', element: <Profile /> },
      { path: '/add', element: <Suspense fallback={null}><AddBook /></Suspense> },
      { path: '*', element: <Home /> },
    ],
  },
], { basename: import.meta.env.BASE_URL.replace(/\/$/, '') || '/' })

// Ask the browser to keep IndexedDB data even under storage pressure.
navigator.storage?.persist?.()
getSetting<'Automatic' | 'Light' | 'Dark'>('theme', 'Automatic').then(applyTheme)

// Find series for books that don't have one checked yet, a few seconds after launch and whenever we come back online.
setTimeout(() => backfillSeries(), 3000)
window.addEventListener('online', () => backfillSeries())

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <RouterProvider router={router} />
  </StrictMode>,
)
