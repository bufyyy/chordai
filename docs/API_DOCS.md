# Code reference

The main modules of `client/src`. Chords are always **vocabulary tokens** (`C#m7`,
`Ab`, `Bbsus4`); use `modelService.toVocabToken` to turn user input into one.

## `services/modelService.js` (singleton, default export)

| Member | Description |
|---|---|
| `loadModel(onProgress?)` | Loads TensorFlow.js, the model and `mappings.json`. Calls share one promise; after a failure the next call retries. `onProgress(fraction)` goes from 0 to 1. |
| `predictNextChord(chords, genre, adventure, section = 'any')` | Returns `{ chord, candidates }`. `candidates` is the top 5 `{ token, prob }` plus the sampled chord. |
| `getRandomStartChord(adventure)` | A start chord: plain triads below 30, then 7ths, sus and dim chords, then any chord. |
| `toVocabToken(chord)` | Respells any input (`Db`, `g#m`, `F♯m7`) into a vocabulary token, or returns `null`. |
| `transposeChord(chord, semitones)` / `transposeProgression(chords, semitones)` | Transposes and stays inside the vocabulary. |
| `detectKey(chords)` | Returns e.g. `'A Minor'`. Scores all 24 keys. |
| `chordsToRomanNumerals(chords, key)` | Returns e.g. `['i', 'iv', 'V7', 'VII']`. |
| `formatChordForDisplay(chord)` / `formatChordWithSymbols(chord)` | Display text: `F#m` and `F♯m`. |
| `genres`, `sections`, `chords`, `mappings` | Available after loading. |

## `services/audioEngine.js`, via `getAudioEngine()`

Octaves are scientific: the root of `chordToMidi('C', 4)` is MIDI 60 (middle C).

| Member | Description |
|---|---|
| `playProgression(chords, tempo, loop, octave = 3, durations, style = 'chords')` | Plays the chords. `durations` are beats per chord (1–8); `style` is `chords`, `strum`, `arpeggio` or `updown`. Tempo changes apply live. |
| `playChord(chord, duration = '2n', octave = 3, midiNotes?)` | Plays one chord, or the given notes (e.g. its voicing). |
| `stop()`, `toggleLoop()`, `setTempo(bpm)`, `setVolume(db)`, `setAudioQuality(q)` | Playback controls. |
| `changeSynthType(type)` | One of `acoustic-piano`, `electric-piano`, `pad`, `synth-lead`, `organ`, `strings`, `electric`. |
| `chordToMidi(chord, octave)` | Returns ascending MIDI notes, or `[]` for an unreadable chord. |
| `voiceProgression(chords, octave, smooth = voiceLeading)` | MIDI notes per chord. With `smooth`, each chord takes the inversion nearest the previous one; otherwise root position. Playback and MIDI export use it. |
| `voiceLeading` | `true` by default; the store's `voiceLeading` toggle keeps it in sync. |
| `rhythm` | `{ metronome, bass, drums }`, all off by default; read as each note sounds, so the store's `rhythm` switches them live. |
| `scoreProgression(chords, octave, durations, style)` | Every note in beats: the keys in `style` plus the metronome, drum and bass parts. Playback and MIDI export both use it. |
| `exportToMidi(chords, fileName, { durations, octave, tempo, style })` | Downloads a standard MIDI file: keys on channel 1, plus the bass on channel 2 and the drums on channel 10 when they are on. |
| `exportToWav(chords, fileName, { durations, octave, tempo, style })` | Renders one pass offline (faster than real time) with the current instrument, voicing, style and rhythm parts, normalized to -1 dBFS, and downloads a 16-bit WAV. Playback started meanwhile waits for the render. |
| `onChordChange(index)`, `onPlaybackEnd()` | Callbacks you can assign. |

## `store/useStore.js` (Zustand)

The current progression is `{ chords, durations, chordItemIds, metadata: { genre, octave, … }, predictions?, sections? }`.

| Action | Description |
|---|---|
| `loadProgression(progression)` | Fills in durations and ids, clamps the octave (1–6), detects the key and stops playback. |
| `replaceChord(i, chord)`, `addChord(i, chord)`, `removeChord(i)`, `moveChord(from, to)` | Edits. Only vocabulary chords are accepted, at most 32. |
| `setChordDuration(i, beats)` | Sets a chord's length, 1–8 beats. |
| `transposeProgression(semitones)` | Transposes and moves the octave when the first chord passes C. |
| `continueProgression(count)` | Asks the model for `count` more chords with the form's genre, section and adventure. Stops if another progression is loaded meanwhile. |
| `undo()`, `redo()` | Step through snapshots of the progression and key (up to 50). Every action above records one, as does `saveUndoPoint()`, which generation calls first. |
| `addToast({ type, message, duration })` | Shows a notification. |

The progression, detected key and form inputs (genre, section, adventure, octave,
count) are saved to localStorage under `chordai_session`, so they survive a reload.

## `utils/exportUtils.js`

| Function | Description |
|---|---|
| `generateShareUrl(progression)` | Returns `origin?p=…`, where `p` is base64 JSON `{ c: chords, d: durations, g: genre, o: octave }`. |
| `decodeProgressionFromUrl()` | Reads `?p=`. Returns `null` if it is missing or broken. The caller must still check the chords. |
| `copyShareUrl(progression)` | Copies the link to the clipboard. |
| `exportAsPdf(progression)` | Downloads a printable PDF. Loads jsPDF on first use. |

## `utils/storage.js`

| Function | Description |
|---|---|
| `saveToHistory`, `getHistory`, `deleteHistoryItem`, `clearHistory` | Up to 20 entries. A repeated progression moves to the top. |
| `saveToFavorites`, `getFavorites`, `removeFromFavorites`, `isInFavorites`, `clearFavorites` | Favorites. |
| `getSettings()`, `updateSetting(key, value)` | Settings: `audioQuality`, `defaultTempo`, `autoSaveHistory`, merged over the defaults. |
| `exportAllData()`, `importData(data)` | Backup and restore. `importData` returns `false` and writes nothing if any section is malformed, and drops unknown settings. |
| `clearAllData()`, `getStorageUsage()` | Every `chordai_*` key, including the saved session. |
| `migrateLegacyOctaves()` | Runs at startup. History and favorites saved before 2026-12-14 used octave numbers one higher; they are shifted down once and marked `octaveFixed`. `importData` applies the same fix to old backups. |
