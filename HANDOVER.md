# ACOS prototype: handover for a colleague

## Run it
1. Install Node.js 20+ (and Git if you want the history).
2. In this folder: `npm install`, then `npm run dev`, open http://localhost:5173
3. Pick **Workflow 2** at the top. Details are in `README.md`.

## Source-of-truth library (optional but it is the primary option in Workflow 2, step 00)
The app reads brand and retailer files from the folder **next to this project** (`..\`):

    Unilever_Prototype\
      acos-prototype\          <- this project
      Vaseline | Knorr | TRESemmé | Axe\   each with product-information, claims, brand-guidelines
      Retailers\Amazon | Walmart | Target | Any retailer (baseline)\retailer-guidelines\

These folders are NOT in this package (they hold client files). Copy them from the shared location next to the project, or set `ACOS_SOT_ROOT` to wherever they are. Without them the app still works with uploads for the session, and the sample retailers A/B/C.
Uploads made in the library are saved into those folders (dev/preview server only).

## Multi-retailer requests (Workflow 2)
One request can have a lane per retailer (Amazon, Walmart, Target, Generic = the baseline folder, plus sample retailers). Shared: GTINs, product info, claims, brand guidelines. Per lane: retailer guidelines, content, checks, approval/lock, file, send, step. The latest guideline file per retailer loads automatically; another version can be ticked or uploaded per retailer card. Code: `store.tsx` keeps the active lane in the old top-level fields and parks the others in `lanes` (`setRetailers`, `switchLane`, `addRetailer`, `inLane`, `lanesView`, `generateAllLanes`); new screens `LaneTabs.tsx` and `RetailerCompare.tsx`. Old saved sessions load as one-retailer requests. Tests: the Playwright scripts used during development (groups, knorr, retailers, uploads, brands, onebrand, strict2, regen, lanes) are not in this package.

## Live enrichment (step 03)
Off by default. To switch retrieval on, put a key in `.env` beside this file (the file is gitignored):

    ANTHROPIC_API_KEY=sk-ant-...

then restart the dev server. Without it the app still runs and says plainly that retrieval is not live; it never invents results. The key stays in `enrichPlugin.ts` (dev/preview server only) and never reaches the browser. Only a short public search phrase can cross that boundary — the plugin refuses anything longer than one line of 200 characters, so uploaded client material cannot be sent out. Details in `README.md`.

## Working safely
- Go back to an older version: `git tag` lists versions (v1-baseline … v7-multi-retailer; later work is in `git log`); `.\scripts\restore.ps1` restores a saved snapshot.
- Before a batch of changes: `.\scripts\snapshot.ps1 -Note "what you are about to change"`, then commit with git.
- Code map: `src/workflow2/` (screens and store), `src/domain/` (rules, file readers), `src/data/` (all sample data), `sotPlugin.ts` (the folder library endpoint).
- Everything is front-end only; mocks are labelled in the UI.
