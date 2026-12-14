# Unread

A personal library and reading companion. It's an installable web app (PWA) built for iPhone first, and it also works on Android and desktop.

- **Library**: reading status and ownership are tracked separately. Also copies and formats, smart shelves, series, and Goodreads/StoryGraph CSV import.
- **Reading**: progress, a session timer that survives reloads, a notes and quotes journal, and a finish flow.
- **Discover**: "Help me choose" recommends from books you already own and explains each pick. Search and barcode scanning use Open Library.
- **Profile**: your year in books, a reading goal, backup and restore, and light or dark appearance.

Data is stored on the device in IndexedDB (Dexie). There's no account or server yet.

## Run

```
npm install
npm run dev      # http://localhost:5173, also on your LAN
npm run build    # production build in dist/
```

Camera scanning and installing to the Home Screen need HTTPS, so test on a phone through the deployed site.

## Deploy

```
npm run deploy   # builds for /unread/ and publishes to GitHub Pages (gh-pages branch)
```

Live at https://leo-alexa.github.io/unread/
