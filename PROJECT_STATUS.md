# Project status

_December 2026, version 1.2.0. Live at [chordai.vercel.app](https://chordai.vercel.app)._

## What's there

- **Model v3:** 2-layer LSTM, 888K parameters, conditioned on 13 genres and 7 song
  sections. It runs in the browser with TensorFlow.js. See [docs/TRAINING.md](docs/TRAINING.md).
- **Generation:**
  - single progressions or full songs (verse, chorus, bridge…)
  - an adventure slider that controls temperature
  - AI Insights showing the candidates the model weighed
- **Editing:** swap, add, remove, transpose, per-chord length in beats; key detection
  and Roman numerals.
- **Playback:** sampled grand piano and synth presets, block chords or arpeggios,
  loop, live tempo, keyboard visualizer.
- **Saving and sharing:**
  - history, favorites and a library of famous progressions
  - share links, MIDI and PDF export, backup and restore
  - the session survives a reload
- **Quality:**
  - Vitest unit tests for model logic, store, audio, storage and components
  - Playwright smoke tests against the production build
  - ESLint with no warnings
  - GitHub Actions runs all of these on every push
  - Vercel deploys `main` through its Git integration

## Known limitations

- The v3 training code is not in this repository, so the model can't be retrained from it.
- The model knows 7 chord qualities only (no 9ths, add9, slash chords).
- No service worker. The app needs a connection on first load.
- The interface is English only.

## Ideas

- Voice leading: pick the nearest inversion instead of root position
- Undo/redo in the editor
- Regenerate one chord, lock chords, continue a progression
- Fix generation to a chosen key
- Drag-and-drop reordering (`moveChord` is ready in the store)
- WAV export, Web MIDI input, guitar chord diagrams
