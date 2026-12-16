# DesigningSPACE project log

**Last updated 16 December 2026 · Local live editing implemented**

## 30-second recap

We built a React and SVG whiteboard with local drafts and shared editing on saved boards. WebSocket rooms relay cursor positions and previews. The Python server saves completed edits to SQLite before broadcasting them. Three connected test clients verified simultaneous editing and room isolation.

## Step by step

### 01 · Define the user journey

**12 December 2026 · Discussed**

A developer creates a board for a URL shortener, adds an API and a database, and connects them with a labeled arrow. A teammate joins, adds a cache and leaves a comment about expiration. Both can reopen the design later.

This example gives us one workflow to test as the product grows.

### 02 · Sketch the interface

**12 December 2026 · Drafted text wireframes in the planning discussion**

- **Dashboard** — Create a board, browse recent designs and switch between personal and team workspaces.
- **Editor** — Drag components from a left sidebar onto a dotted canvas. Select a component to edit its properties or read comments on the right. The top bar shows save status, collaborators and sharing controls.

We proposed starting with structured diagrams because services and connections map directly to nodes and edges. Freehand drawing can follow later.

### 03 · Compare technical approaches

**12 December 2026 · Proposed, pending implementation**

| Area | Proposed choice | Why it fits |
| --- | --- | --- |
| Frontend | React, TypeScript, Vite, Tailwind CSS | Build the editor and reuse typed components across screens. |
| Diagram editor | React Flow | Use built-in connections, zoom and pan while designing our own service and database nodes. |
| Backend | Node.js, Express, TypeScript | Use HTTP for board management and WebSockets for live edits. Start with one backend deployment. |
| Collaboration | Yjs and Hocuspocus | Merge concurrent edits and share temporary cursor positions separately from saved content. |
| Storage | PostgreSQL and Prisma | Store workspace relationships, permissions and each board’s binary Yjs document. |
| Authentication | Better Auth | Manage sign-in and sessions. Our server still needs to enforce board permissions over HTTP and WebSockets. |
| Tests | Vitest and Playwright | Test board logic and simulate two teammates in separate browser sessions. |

**Interview question to revisit** — What happens if one person renames a database while another moves it? We plan to store the label and position as separate shared fields. Replacing the entire node on each edit could lose one change. We will test both edits together.

### 04 · Implement the sketch editor

**14 December 2026 · Local implementation**

1. Chose freehand drawing first after clarifying the product direction. Replaced the proposed React Flow foundation with SVG objects for strokes, shapes, text and arrows. Used JavaScript and JSX with Vite because the React TypeScript declarations were unavailable offline.
2. Initialized Git on main and added a README, ignore rules, dependency lockfile and GitHub Actions checks.
3. Built an editable sample architecture, drawing tools, selection, pan, zoom, undo, redo, local storage and SVG export. Arrows and labels move independently.
4. Verified three model tests, a direct esbuild bundle and a server-side React rendering check. Windows denied subprocess creation for Vite and Chrome. The browser walkthrough in README and the standard Vite build remain unverified.

**Interview takeaway** — Pointer positions are measured on screen. Subtracting the pan offset and dividing by zoom gives the board coordinates. Saving these coordinates lets two users eventually view the same drawing at different zoom levels.

### 05 · Pencil cursor and local persistence

**14 December 2026**

1. The initial editor worked in the user's browser. Added a pencil cursor only for Pen, with its hotspot at the tip.
2. Used Python's standard library and SQLite for local development because PostgreSQL, Docker and the proposed Node database dependencies were unavailable. The original Express and Prisma design remains a proposal.
3. Added create, list, read, update and delete routes. Connected them to the Boards dialog and preserved browser autosave for drafts. Database saves are explicit.
4. Verified three model tests and two HTTP tests covering restart persistence, validation, updates, stale versions and deletion. Verified the bundled editor and API list over localhost. Vite subprocess creation was blocked by Windows, so the build used esbuild directly. The new browser interactions still need a visual check.

**Interview takeaway** — Optimistic concurrency control checks the expected version in the SQL write itself. A stale save returns HTTP 409 so the editor can preserve the draft. This detects conflicts but does not merge simultaneous edits.

### 06 · Live editing and cursors

**16 December 2026**

1. Added Join live and Copy link for each saved board. Guests use a separate editor session so the original browser draft stays intact.
2. Added WebSocket rooms, temporary cursor positions and stroke previews, and automatic reconnect. The server sends the saved board on join and reconnect.
3. Split edits into add, remove, patch and rename operations. A single server orders updates. Yjs and WebSocket packages were unavailable offline, so this prototype uses a local Python WebSocket implementation. It does not merge offline work.
4. Protected active sessions against whole-board replacement and deletion. Kept undo history local and removed entries that would overwrite a teammate's work.
5. Passed five JavaScript tests and three Python tests, including real WebSocket connections, simultaneous move and rename, preview cleanup, room isolation, a large stroke, rejected stale changes and a reconnect. Direct esbuild bundling succeeded. Windows blocked the Vite subprocess and headless Chrome. The two-window visual walkthrough is pending.

**Interview takeaway** — The connection transports messages. The merge rules determine whether edits survive. Sending only changed fields keeps a concurrent label edit when a collaborator moves a card. For the same field, server order decides which value wins.

**Next** — Verify the browser walkthrough, then add authentication and enforce board roles on HTTP requests and WebSocket joins and edits.

## First demo checklist

Use two local browser sessions until access control is ready. Keep the camera and undo history local when introducing collaboration.

| Step | Build | How we’ll verify it |
| --- | --- | --- |
| 04 | Single-board editor | Rename and move the example services. Sketch a cache, add an arrow and a label, reload and export. |
| 05 | Persistent storage | Save from Boards, restart the server and reopen the board. Check labels, positions and connections. |
| 06 | Live editing and cursors | Open the same board twice. Rename a node in one window while moving it in the other. Both windows must show both changes. |

**First demo milestone** — Steps 04–06 pass together. Record a short walkthrough and the test results here.

## From demo to shareable MVP

- [ ] **07** Add sign-in, personal and team workspaces, and a dashboard to create, reopen, rename and delete boards.
- [ ] **08** Add sharing and owner, editor and viewer roles. Verify that a viewer cannot write through either HTTP or WebSockets.
- [ ] **09** Add comments attached to components. Verify that a comment stays with a moved component.
- [ ] **10** Automate the core two-user workflow, deploy the app and document how to run it locally.
- [ ] **11** Measure synchronization latency and concurrent users under stated test conditions. Use verified results in the resume.

**Later** — Freehand tools, version history, exports, Redis if scaling requires it, and AI-assisted architecture reviews.

## How to update this log

After each working session, refresh the recap, add an entry under **Step by step** and mark verified milestones complete. If something fails, record the failure and the next check.

### Entry template

> **Step and date** — What did we work on?  
> **Change** — What works now? Link the relevant files or commit.  
> **Reason** — Why did we choose this approach?  
> **Evidence** — What did we test, and what happened?  
> **Interview takeaway** — Explain one thing we learned in plain language.  
> **Next** — What is the smallest useful next step?
