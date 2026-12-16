# DesigningSPACE

A sketch-first whiteboard for developers working through system designs. Edit a private browser draft or join a saved board in a local WebSocket room.

## Run locally

Use Node.js 22, npm and Python 3.10+. From the project root run

```sh
npm ci
npm run api
```

In a second terminal run `npm run dev`. Open the local address Vite prints. Vite forwards /api to the Python server on 127.0.0.1 port 8787. Use the same Vite address as before to retain your browser draft.

Alternatively, after `npm run build`, the API also serves the built editor at http://127.0.0.1:8787/. Browser drafts are separate on each origin.

Use `npm test` for editor and merge tests and `npm run test:api` for HTTP and WebSocket tests with temporary databases.

## Try live editing in two windows

1. Start the API and frontend. In **Boards**, save your draft to the database or choose an existing board.
2. Click **Join live** on the saved row. This opens a new tab using the database snapshot. The original draft remains separate.
3. Choose **Copy link** and paste the address into another window on the same computer. Both windows should show two guests online.
4. Move a card in one window while changing its label in the other. Try drawing a stroke, deleting it and undoing the deletion. Use different zoom levels to check cursor alignment.
5. Wait for **Live** before closing. Reopen the link and check that the saved objects return. To see the result in the original draft window, reopen the board from the database.

Live edits save automatically. Full-board replacement and deletion through REST return HTTP 409 while anyone is connected. The live client never writes to the browser draft. Links point to localhost and work only on the same computer.

### How collaboration works

The [live client](src/Live.jsx) joins `/api/live/{boardId}`. The [room](backend/live.py) sends a snapshot, then orders edits under a per-board lock. SQLite commits each accepted change before the server broadcasts it. A move changes coordinates and a rename changes text, so both can survive a concurrent edit. The last accepted update to a field wins. A deleted object rejects further patches.

Cursors and partial drawing previews are temporary. Each guest has a local undo stack. Remote edits invalidate overlapping undo entries. Reconnection reloads the latest committed snapshot and resets undo history. Check your last gesture after an interruption because unconfirmed changes can be lost. Offline editing and distributed CRDT synchronization are outside this release.

## Try the editor

1. Choose Select (V) and drag a service. Double-click its label to edit it.
2. Draw with Pen (P), Rectangle (R), Ellipse (O) or Arrow (A). Choose a stroke color and width in the bottom palette.
3. Press T and click to add text. Use E to erase one object per click.
4. Hold Space and drag to pan, scroll to zoom, or use Fit to recover the diagram.
5. Undo with Ctrl/Cmd+Z and redo with Ctrl/Cmd+Shift+Z. The board keeps up to 50 undo steps during the session.
6. Reload to check local saving. Export downloads a standalone SVG of the artwork.

The browser autosaves one draft per origin. **Boards → Save to database** writes an editable snapshot. Save changes explicitly before using New or Open. Save a copy creates another board. New resets the draft and undo history. Tabs share the local draft, so keep one editing tab open. Arrows and labels move independently.

## Local board API

The [Python server](backend/server.py) creates data/boards.sqlite3 on first run using the standard library. Git ignores this file. Each board stores its name, SVG object list as JSON, version and update time. Requests with a body require application/json and allow up to 5 MiB.

| Method | Path | Body or result |
| --- | --- | --- |
| GET | /api/boards | List board metadata |
| POST | /api/boards | Send `{"name":"Sketch","items":[]}` to create version 1 |
| GET | /api/boards/{id} | Read metadata and all objects |
| PUT | /api/boards/{id} | Send name, items and current version |
| DELETE | /api/boards/{id} | Send `{"version":1}` using the current version |

Updates increment the version. A stale update or delete returns HTTP 409. Save a copy to keep your edits before reopening the latest version.

## How it works

- [Editor](src/main.jsx) converts pointer coordinates into board coordinates and previews each gesture before committing it to history.
- [Renderer](src/Art.jsx) draws each object as SVG so the browser can scale and export vector artwork.
- [Model](src/model.js) contains the example, zoom math, bounds and undo history.
- [Project log](PROJECT_LOG.md) records decisions, checks and the collaboration roadmap.

This local demo uses one Python process, guest identities and a small browser WebSocket transport. It has no access controls. Keep it on localhost.
