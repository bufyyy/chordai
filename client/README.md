# ChordAI client

The React + Vite app behind [chordai.vercel.app](https://chordai.vercel.app). The
project overview is in the [root README](../README.md), and module reference is in
[docs/API_DOCS.md](../docs/API_DOCS.md).

## Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Dev server on http://localhost:3000 |
| `npm run build` / `npm run preview` | Production build in `dist/` and a local preview of it |
| `npm test` | Vitest in watch mode (`npx vitest run` for a single run) |
| `npm run test:coverage` | Unit tests with a V8 coverage report |
| `npm run test:e2e` | Builds, then runs the Playwright smoke tests in `e2e/` against `vite preview` (first time: `npx playwright install chromium`) |
| `npm run lint` / `npm run format` | ESLint and Prettier |

## Layout

```
public/model/      TensorFlow.js model (model.json + weights) and mappings.json
public/samples/    Salamander grand piano samples (see ATTRIBUTION.txt)
src/components/    UI
src/services/      modelService (inference), audioEngine (Tone.js, MIDI)
src/store/         Zustand store; the session is persisted to localStorage
src/utils/         storage (history, favorites, settings), exportUtils (share links, PDF)
src/fonts/         Self-hosted Bagel Fat One and Gabarito (SIL OFL)
e2e/               Playwright smoke tests
```

TensorFlow.js and jsPDF are loaded on demand, so the first page load only fetches
the app itself.
