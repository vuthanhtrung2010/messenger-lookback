# Messenger Lookback

A private, local dashboard for your Messenger export, built with Laravel for Rust, Inertia, and React.

- Rank conversations by messages you sent or by total messages exchanged.
- Search by name and sort by earliest first message or most recent activity.
- Compare monthly activity across the archive or inspect a single conversation.
- Read the earliest exported message with its sender, date, and any supported image found in the ZIP.

## Run locally

Requires Rust 1.99+ and Node.js 22.18+.

```sh
npm ci
npm run build
cargo run --locked -- key:generate  # First run only
```

In `.env`, point `MESSENGER_ARCHIVE` at your export. You can also put `messages.zip` in `storage/app/` to use the default path.

```ini
MESSENGER_ARCHIVE=/path/to/messages.zip
```

Run `cargo run --locked` and open [http://127.0.0.1:8000](http://127.0.0.1:8000). For live frontend development, use `npm run dev` after setting up `.env`.

## Archive format and counts

This app reads a ZIP with one JSON file per conversation at its root. Each file contains `participants`, `threadName`, and `messages`. An entry includes `senderName`, a Unix timestamp in milliseconds, and the available text and media metadata.

The dashboard counts exported entries, including media, links, placeholders, and unsent entries. It chooses the first entry by timestamp. Dates, monthly activity, and active days use Bangkok time. Empty conversation files remain searchable.

The app infers your name as the most frequent participant across conversations when there is a unique match. Set `MESSENGER_OWNER` to your exact display name in `.env` to override it or to use sent and received counts with an archive that contains only one conversation.

The server reads and summarizes the ZIP in memory. Photos from first messages are read from the archive on demand when a matching JPEG, PNG, WebP, or GIF is available. Restart the app when you change the archive or rebuild the production frontend. The server listens on loopback by default.

## Checks

```sh
cargo test --locked
npm run check
npm run types:check
```
