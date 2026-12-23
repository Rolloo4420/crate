# Crate

A phone app for a DJ's vinyl collection. Plain HTML, CSS and JavaScript modules: no build step, no server.

- Run locally: serve this folder over http (for example `npx http-server`), then open it. The camera and installing need https or localhost.
- Publish: put these files on any free static host with https. On every release, change `VERSION` in `js/config.js` and `V` in `sw.js` together, or phones keep the old copy.
- Google Drive backup is hidden until `GOOGLE_CLIENT_ID` in `js/config.js` is filled in (OAuth web client, scope `drive.file`, the site's address as an authorised JavaScript origin).
- Discogs token: each user pastes their own in More, Autofill. Never put one in the code.

| File | What it does |
|---|---|
| `js/store.js` | records, moods, crates, shelves, health |
| `js/backup.js`, `js/zip.js`, `js/drive.js` | backup file, merging two copies, Google Drive |
| `js/photo.js` | shrinks a photo to about 90 KB and a cover to about 12 KB |
| `js/lookup.js`, `js/player.js`, `js/scan.js` | release lookup, YouTube and SoundCloud players, barcodes |
| `js/tempo.js` | BPM and key from a rekordbox collection file or GetSongBPM |
| `js/screens/` | the screens |

Stage 2 (Analyse BPM and key, mix suggestions) is not built yet.
- `js/listen.js` works out BPM and key from the microphone, on the phone. Measured on 71 GiantSteps tracks; the key is a best guess.
- Lookup never fills in an unsure match. Bandcamp and Beatport refuse automated reading and no shop lets another web page read it, so Crate opens their search and reads what is pasted back (`js/paste.js`).
- BPM and key data can come from [GetSongBPM](https://getsongbpm.com), with each user's own key. `credits.html` holds the link back that they require: keep it.
- Deezer was tried for BPM: it had one for 5 of 25 underground tracks, never a key, and web pages may not read it.
