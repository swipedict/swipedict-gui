# swipedict-gui

The SwipeDict PWA (Vue 3 + Vite + Dexie).

## Setup

```bash
npm install
cp .env.example .env   # then fill in VITE_GOOGLE_CLIENT_ID
npm run dev            # app on :5173
npm run backend        # serves ../swipedict-dictionaries on :8080
```

`.env` is gitignored. It holds one variable:

| Variable | Used by | Effect when missing |
|---|---|---|
| `VITE_GOOGLE_CLIENT_ID` | Google Drive cloud sync | `isGoogleDriveEnabled` is false, and Vite tree-shakes the whole sync feature out of the bundle |

There is no longer a second `.env.premium`. Cloud sync used to be gated behind a separate
"premium" build that differed only by having this variable set; the app now ships one flavour
with the feature available to everyone.

## Scripts

| Script | Does |
|---|---|
| `dev` | Vite dev server |
| `backend` | Static server for the dictionary data the app fetches |
| `build` | Type-check, unit tests, then production build. **Both gate the build** — it will not emit with type errors or a failing test |
| `type-check` | `vue-tsc` for the app and its tests (`tsconfig.app.json`) and for the build scripts (`tsconfig.node.json`) |
| `test` | Unit tests in `tests/unit` (Vitest, under a second) |
| `test:browser` | The real app in a headless Chrome: gamepad, learning modes, all pages, backup and restore (half a minute to two minutes). Starts its own servers and a temporary Chrome profile. `npm run test:browser backup` runs a single check |
| `preview` | Serve the built output |

Note that `type-check` must point at `tsconfig.app.json`. The root `tsconfig.json` is a solution
file (`"files": []` plus project references), so a bare `vue-tsc --noEmit` checks nothing at all
and exits 0 — it looks green while verifying zero files.

Unused variables, imports and parameters are errors too (`noUnusedLocals`, `noUnusedParameters`).

## Deploying

Deployment lives in `swipedict-prv-infra`, not here:

```bash
node swipedict.js release gui --sync
```
