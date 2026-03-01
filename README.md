# Chat

Multi-room chat app built with Bun. WebSockets for real-time messaging, SQLite for persistence.

## Run

```bash
cd server && bun run index.ts
```

Open http://localhost:3000

## Features

- **Rooms** — create and join rooms, see who's online
- **Persistence** — messages and join/leave events saved to SQLite, loaded as history
- **URL state** — `?name=safi&room=General` auto-reconnects on refresh
- **Real-time** — messages, presence updates, and room lists broadcast via WebSocket pub/sub

## Stack

- **Server**: `Bun.serve()` with WebSocket handlers + `bun:sqlite`
- **Client**: vanilla TypeScript auto-bundled by Bun's HTML imports

## Structure

```
server/
  index.ts    Bun.serve() — HTTP routes + WebSocket handlers
  db.ts       SQLite schema + queries (WAL mode)
client/
  index.html  3-view UI (name, room list, chat)
  frontend.ts WebSocket client + DOM rendering
  style.css   Dark theme styling
```
