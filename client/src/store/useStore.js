import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import modelService from '../services/modelService';
import { getAudioEngine } from '../services/audioEngine';
import { STORAGE_KEYS } from '../utils/storage';

const clampDurationBeats = (beats) => Math.max(1, Math.min(8, beats));
const clampOctave = (octave) => Math.max(1, Math.min(6, octave));
const MAX_PROGRESSION_CHORDS = 32;
const createChordItemId = () => `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;

const isValidChordToken = (chord) => {
  if (typeof chord !== 'string' || !chord.trim()) return false;
  if (!Array.isArray(modelService.chords) || modelService.chords.length === 0) return false;
  return modelService.chords.includes(chord);
};

const stopPlaybackIfActive = (state) => {
  if (!state.isPlaying) return {};
  try {
    getAudioEngine().stop();
  } catch (error) {
    // Keep state transition resilient even if audio engine teardown fails.
    console.error('Failed to stop audio engine during progression mutation:', error);
  }
  return {
    isPlaying: false,
    currentChordIndex: -1,
  };
};

const ensureProgressionDurations = (progression) => {
  if (!progression || !Array.isArray(progression.chords)) return progression;

  const incomingDurations = Array.isArray(progression.durations) ? progression.durations : [];
  const durations = progression.chords.map((_, index) => {
    const duration = Number(incomingDurations[index]);
    return Number.isFinite(duration) ? clampDurationBeats(duration) : 4;
  });

  if (
    incomingDurations.length === durations.length &&
    incomingDurations.every((duration, index) => duration === durations[index])
  ) {
    return progression;
  }

  return {
    ...progression,
    durations,
  };
};

const ensureProgressionChordItemIds = (progression) => {
  if (!progression || !Array.isArray(progression.chords)) return progression;
  const incoming = Array.isArray(progression.chordItemIds) ? progression.chordItemIds : [];
  const chordItemIds = progression.chords.map((_, index) => incoming[index] || createChordItemId());

  if (
    incoming.length === chordItemIds.length &&
    incoming.every((id, index) => id === chordItemIds[index])
  ) {
    return progression;
  }

  return {
    ...progression,
    chordItemIds,
  };
};

const ensureProgressionShape = (progression) =>
  ensureProgressionChordItemIds(ensureProgressionDurations(progression));

// Undo history: whole snapshots of what the editor shows.
const UNDO_LIMIT = 50;
const snapshot = ({ currentProgression, detectedKey }) => ({ currentProgression, detectedKey });
// Spread into every set() that changes the progression, so the change can be undone.
const recordUndo = (state) => ({
  past: [...state.past, snapshot(state)].slice(-UNDO_LIMIT),
  future: [],
});

const useStore = create(
  persist(
    (set, get) => ({
      // Model state
      model: null,
      isModelLoading: true,
      modelLoadProgress: 0,
      modelError: null,

      // User input state
      genre: 'pop',
      section: 'any', // song section conditioning: any|verse|chorus|bridge|intro|outro|other
      adventure: 50, // 0-100
      octave: 3, // scientific octave of the root: 3 → C3
      count: 4,

      // Generated progression state
      currentProgression: null,
      isGenerating: false,
      detectedKey: null,
      past: [], // undo stack
      future: [], // redo stack

      // Audio playback state
      isPlaying: false,
      isLooping: false,
      playbackStyle: 'chords', // chords | strum | arpeggio | updown
      rhythm: { metronome: false, bass: false, drums: false }, // backing parts under the keys
      voiceLeading: true, // each chord in the inversion closest to the previous one
      tempo: 120,
      currentChordIndex: -1,

      // Toast notifications
      toasts: [],

      // UI state
      isSettingsOpen: false,
      isLibraryOpen: false,
      isSidebarOpen: false,
      isChordPickerOpen: false,
      isAbTestOpen: false,
      abTestSeed: 'C',

      // Actions - Model
      setModel: (model) => set({ model }),
      setModelLoading: (isLoading) => set({ isModelLoading: isLoading }),
      setModelLoadProgress: (progress) => set({ modelLoadProgress: progress }),
      setModelError: (error) => set({ modelError: error }),

      // Actions - Input
      setGenre: (genre) => set({ genre }),
      setSection: (section) => set({ section }),
      setAdventure: (adventure) => set({ adventure }),
      setOctave: (octave) => set({ octave }),
      setCount: (count) => set({ count }),

      // Actions - Progression
      setCurrentProgression: (progression) => {
        set({ currentProgression: ensureProgressionShape(progression) });
      },

      setDetectedKey: (key) => set({ detectedKey: key }),

      // Load a saved/library progression into the editor: normalizes shape,
      // falls back to the current octave (old saved entries lack it), recomputes
      // the detected key, and stops any active playback.
      loadProgression: (progression) => {
        const state = get();
        if (!progression || !Array.isArray(progression.chords) || progression.chords.length === 0) {
          return;
        }

        const octave = clampOctave(Number(progression.metadata?.octave) || state.octave || 3);
        const safeProg = ensureProgressionShape({
          ...progression,
          metadata: { ...progression.metadata, octave },
        });

        set({
          currentProgression: safeProg,
          detectedKey: modelService.detectKey(safeProg.chords),
          currentChordIndex: -1,
          ...recordUndo(state),
          ...stopPlaybackIfActive(state),
        });
      },

      clearProgression: () => set({ currentProgression: null, detectedKey: null }),

      replaceChord: (index, newChord) => {
        const state = get();
        const prog = state.currentProgression;
        if (!prog || !prog.chords || index < 0 || index >= prog.chords.length) return;
        if (!isValidChordToken(newChord)) return;

        const safeProg = ensureProgressionShape(prog);
        const updatedChords = [...safeProg.chords];
        updatedChords[index] = newChord;

        set({
          currentProgression: {
            ...safeProg,
            chords: updatedChords,
            romanNumerals: undefined,
            predictions: undefined,
          },
          detectedKey: modelService.detectKey(updatedChords),
          ...recordUndo(state),
          ...stopPlaybackIfActive(state),
        });
      },

      addChord: (index, chord) => {
        const state = get();
        const prog = state.currentProgression;
        if (!prog || !Array.isArray(prog.chords)) return;
        if (!isValidChordToken(chord)) return;

        const safeProg = ensureProgressionShape(prog);
        if (safeProg.chords.length >= MAX_PROGRESSION_CHORDS) return;

        const insertIndex = Math.max(0, Math.min(index, safeProg.chords.length));
        const updatedChords = [...safeProg.chords];
        const updatedDurations = [...safeProg.durations];
        const updatedChordItemIds = [...safeProg.chordItemIds];

        updatedChords.splice(insertIndex, 0, chord);
        updatedDurations.splice(insertIndex, 0, 4);
        updatedChordItemIds.splice(insertIndex, 0, createChordItemId());

        const previousIndex = state.currentChordIndex;
        const nextCurrentIndex =
          previousIndex >= 0 && insertIndex <= previousIndex ? previousIndex + 1 : previousIndex;

        set({
          currentProgression: {
            ...safeProg,
            chords: updatedChords,
            durations: updatedDurations,
            chordItemIds: updatedChordItemIds,
            romanNumerals: undefined,
            predictions: undefined,
            sections: undefined,
          },
          currentChordIndex: nextCurrentIndex,
          detectedKey: modelService.detectKey(updatedChords),
          ...recordUndo(state),
          ...stopPlaybackIfActive(state),
        });
      },

      removeChord: (index) => {
        const state = get();
        const prog = state.currentProgression;
        if (!prog || !Array.isArray(prog.chords)) return;

        if (prog.chords.length <= 1) return;
        if (index < 0 || index >= prog.chords.length) return;

        const safeProg = ensureProgressionShape(prog);
        const updatedChords = [...safeProg.chords];
        const updatedDurations = [...safeProg.durations];
        const updatedChordItemIds = [...safeProg.chordItemIds];

        updatedChords.splice(index, 1);
        updatedDurations.splice(index, 1);
        updatedChordItemIds.splice(index, 1);

        const previousIndex = state.currentChordIndex;
        let nextCurrentIndex = previousIndex;
        if (previousIndex === index) {
          nextCurrentIndex = Math.min(index, updatedChords.length - 1);
        } else if (previousIndex > index) {
          nextCurrentIndex = previousIndex - 1;
        }

        set({
          currentProgression: {
            ...safeProg,
            chords: updatedChords,
            durations: updatedDurations,
            chordItemIds: updatedChordItemIds,
            romanNumerals: undefined,
            predictions: undefined,
            sections: undefined,
          },
          currentChordIndex: nextCurrentIndex,
          detectedKey: modelService.detectKey(updatedChords),
          ...recordUndo(state),
          ...stopPlaybackIfActive(state),
        });
      },

      setChordDuration: (index, beats) => {
        const state = get();
        const prog = state.currentProgression;
        if (!prog || !Array.isArray(prog.chords)) return;
        if (index < 0 || index >= prog.chords.length) return;

        const safeProg = ensureProgressionShape(prog);
        const updatedDurations = [...safeProg.durations];
        updatedDurations[index] = clampDurationBeats(Number(beats) || 4);

        set({
          currentProgression: {
            ...safeProg,
            durations: updatedDurations,
          },
          ...recordUndo(state),
          ...stopPlaybackIfActive(state),
        });
      },

      moveChord: (fromIndex, toIndex) => {
        const state = get();
        const prog = state.currentProgression;
        if (!prog || !Array.isArray(prog.chords)) return;

        const chordCount = prog.chords.length;
        if (
          fromIndex < 0 ||
          fromIndex >= chordCount ||
          toIndex < 0 ||
          toIndex >= chordCount ||
          fromIndex === toIndex
        ) {
          return;
        }

        const safeProg = ensureProgressionShape(prog);
        const updatedChords = [...safeProg.chords];
        const updatedDurations = [...safeProg.durations];
        const updatedChordItemIds = [...safeProg.chordItemIds];

        const [movedChord] = updatedChords.splice(fromIndex, 1);
        const [movedDuration] = updatedDurations.splice(fromIndex, 1);
        const [movedChordItemId] = updatedChordItemIds.splice(fromIndex, 1);
        updatedChords.splice(toIndex, 0, movedChord);
        updatedDurations.splice(toIndex, 0, movedDuration);
        updatedChordItemIds.splice(toIndex, 0, movedChordItemId);

        const previousIndex = state.currentChordIndex;
        let nextCurrentIndex = previousIndex;
        if (previousIndex === fromIndex) {
          nextCurrentIndex = toIndex;
        } else if (fromIndex < previousIndex && previousIndex <= toIndex) {
          nextCurrentIndex = previousIndex - 1;
        } else if (toIndex <= previousIndex && previousIndex < fromIndex) {
          nextCurrentIndex = previousIndex + 1;
        }

        set({
          currentProgression: {
            ...safeProg,
            chords: updatedChords,
            durations: updatedDurations,
            chordItemIds: updatedChordItemIds,
            romanNumerals: undefined,
            predictions: undefined,
            sections: undefined,
          },
          currentChordIndex: nextCurrentIndex,
          detectedKey: modelService.detectKey(updatedChords),
          ...recordUndo(state),
          ...stopPlaybackIfActive(state),
        });
      },

      transposeProgression: (semitones) => {
        const state = get();
        const prog = state.currentProgression;
        if (!prog || !prog.chords?.length || semitones === 0) return;
        const safeProg = ensureProgressionShape(prog);

        const oldFirst = safeProg.chords[0];
        const transposed = modelService.transposeProgression(safeProg.chords, semitones);
        const newFirst = transposed[0];

        const oldChroma = modelService.getChroma(oldFirst);
        const newChroma = modelService.getChroma(newFirst);

        let octave = safeProg.metadata?.octave ?? 3;
        if (oldChroma !== null && newChroma !== null) {
          if (semitones > 0 && newChroma < oldChroma) octave += 1;
          if (semitones < 0 && newChroma > oldChroma) octave -= 1;
        }
        octave = clampOctave(octave);

        set({
          currentProgression: {
            ...safeProg,
            chords: transposed,
            durations: safeProg.durations,
            romanNumerals: undefined,
            predictions: undefined,
            metadata: { ...safeProg.metadata, octave },
          },
          detectedKey: modelService.detectKey(transposed),
          ...recordUndo(state),
          ...stopPlaybackIfActive(state),
        });
      },

      // Ask the model for `count` more chords after the current ones, using the
      // form's genre, section and adventure. One undo step. Stops early if
      // something else replaces the progression meanwhile.
      continueProgression: async (count) => {
        const state = get();
        let shown = state.currentProgression;
        const room = MAX_PROGRESSION_CHORDS - (shown?.chords?.length ?? MAX_PROGRESSION_CHORDS);
        if (state.isGenerating || !shown?.chords?.length || room <= 0) return;

        // No key while it grows, so history doesn't save every step (as in a fresh generation).
        set({ isGenerating: true, detectedKey: null, ...recordUndo(state), ...stopPlaybackIfActive(state) });
        try {
          for (let i = 0; i < Math.min(count, room); i++) {
            const { genre, section, adventure } = get();
            const { chord, candidates } = await modelService.predictNextChord(
              shown.chords,
              genre,
              adventure,
              section
            );
            if (get().currentProgression !== shown) return;
            shown = ensureProgressionShape({
              ...shown,
              chords: [...shown.chords, chord],
              durations: [...shown.durations, 4],
              predictions: [...(shown.predictions ?? shown.chords.map(() => null)), candidates],
            });
            set({ currentProgression: shown });
          }
        } finally {
          set(
            get().currentProgression === shown
              ? { isGenerating: false, detectedKey: modelService.detectKey(shown.chords) }
              : { isGenerating: false }
          );
        }
      },

      // Call before generating a new progression, so it can be undone.
      saveUndoPoint: () => set((state) => recordUndo(state)),

      undo: () => {
        const state = get();
        if (state.isGenerating || !state.past.length) return;
        set({
          ...state.past.at(-1),
          past: state.past.slice(0, -1),
          future: [snapshot(state), ...state.future],
          currentChordIndex: -1,
          ...stopPlaybackIfActive(state),
        });
      },

      redo: () => {
        const state = get();
        if (state.isGenerating || !state.future.length) return;
        set({
          ...state.future[0],
          past: [...state.past, snapshot(state)],
          future: state.future.slice(1),
          currentChordIndex: -1,
          ...stopPlaybackIfActive(state),
        });
      },

      setIsGenerating: (isGenerating) => set({ isGenerating }),

      // Actions - Audio
      setIsPlaying: (isPlaying) => set({ isPlaying }),
      setIsLooping: (isLooping) => set({ isLooping }),
      setPlaybackStyle: (playbackStyle) => set({ playbackStyle }),
      toggleRhythm: (part) => set((state) => ({ rhythm: { ...state.rhythm, [part]: !state.rhythm[part] } })),
      setVoiceLeading: (voiceLeading) => set({ voiceLeading }),
      setTempo: (tempo) => set({ tempo }),
      setCurrentChordIndex: (index) => set({ currentChordIndex: index }),

      // Actions - Toast
      addToast: (toast) => {
        const id = Date.now() + Math.random();
        const newToast = {
          id,
          type: 'info',
          duration: 3000,
          ...toast,
        };

        set((state) => ({
          toasts: [...state.toasts, newToast],
        }));

        return id;
      },

      removeToast: (id) => {
        set((state) => ({
          toasts: state.toasts.filter((toast) => toast.id !== id),
        }));
      },

      // Actions - UI
      setSettingsOpen: (isOpen) => set({ isSettingsOpen: isOpen }),
      setLibraryOpen: (isOpen) => set({ isLibraryOpen: isOpen }),
      setSidebarOpen: (isOpen) => set({ isSidebarOpen: isOpen }),
      setChordPickerOpen: (isOpen) => set({ isChordPickerOpen: isOpen }),
      openAbTest: (seed) => set({ isAbTestOpen: true, abTestSeed: seed || 'C' }),
      setAbTestOpen: (isOpen) => set({ isAbTestOpen: isOpen }),
    }),
    {
      // Survive a page refresh: the progression on screen and the form inputs.
      name: STORAGE_KEYS.SESSION,
      partialize: ({
        currentProgression,
        detectedKey,
        genre,
        section,
        adventure,
        octave,
        count,
      }) => ({
        currentProgression,
        detectedKey,
        genre,
        section,
        adventure,
        octave,
        count,
      }),
    }
  )
);

export default useStore;
