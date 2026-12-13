# DesigningSPACE

A sketch-first whiteboard for developers working through system designs. The first release is a single-user React editor with an editable URL shortener example.

## Run locally

Use Node.js 22 and npm. From the project root run

```sh
npm ci
npm run dev
```

Open the local address Vite prints. Use `npm test` for model tests and `npm run build` for a production bundle.

## Try the editor

1. Choose Select (V) and drag a service. Double-click its label to edit it.
2. Draw with Pen (P), Rectangle (R), Ellipse (O) or Arrow (A). Choose a stroke color and width in the bottom palette.
3. Press T and click to add text. Use E to erase one object per click.
4. Hold Space and drag to pan, scroll to zoom, or use Fit to recover the diagram.
5. Undo with Ctrl/Cmd+Z and redo with Ctrl/Cmd+Shift+Z. The board keeps up to 50 undo steps during the session.
6. Reload to check local saving. Export downloads a standalone SVG of the artwork.

Only one board is saved per browser origin. New replaces it. SVG export preserves a picture, with no import yet. Avoid editing in multiple tabs because the last save wins. Arrows and labels are independent objects.

## How it works

- [Editor](src/main.jsx) converts pointer coordinates into board coordinates and previews each gesture before committing it to history.
- [Renderer](src/Art.jsx) draws each object as SVG so the browser can scale and export vector artwork.
- [Model](src/model.js) contains the example, zoom math, bounds and undo history.
- [Project log](PROJECT_LOG.md) records decisions, checks and the collaboration roadmap.

The current build has no server, authentication or shared sessions. The next milestone is live editing with two clients.
