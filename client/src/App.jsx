import { useCallback, useEffect, useMemo } from 'react';
import ModelLoader from './components/ModelLoader';
import InputForm from './components/InputForm';
import ProgressionDisplay from './components/ProgressionDisplay';
import ChordPlayer from './components/ChordPlayer';
import Sidebar from './components/Sidebar';
import Toast from './components/Toast';
import Tutorial from './components/Tutorial';
import Settings from './components/Settings';
import ProgressionLibrary from './components/ProgressionLibrary';
import AdventureCompare from './components/AdventureCompare';
import useStore from './store/useStore';
import useKeyboardShortcuts from './hooks/useKeyboardShortcuts';
import { getAudioEngine } from './services/audioEngine';
import { getSettings, migrateLegacyOctaves } from './utils/storage';
import { decodeProgressionFromUrl } from './utils/exportUtils';
import modelService from './services/modelService';

function App() {
  const {
    model,
    isSettingsOpen,
    isLibraryOpen,
    isSidebarOpen,
    isChordPickerOpen,
    isAbTestOpen,
    setSettingsOpen,
    setLibraryOpen,
    setSidebarOpen,
    addToast,
    isPlaying,
    isLooping,
    playbackStyle,
    setIsPlaying,
    currentProgression,
    tempo,
    setTempo,
    octave,
    setGenre,
    loadProgression,
    setCurrentChordIndex,
    undo,
    redo,
  } = useStore();

  // A modal (or the chord picker) owns the keyboard and the page behind it.
  const isModalOpen = isSettingsOpen || isLibraryOpen || isAbTestOpen;
  const shortcutsPaused = isModalOpen || isChordPickerOpen;

  // Hydrate settings on app load (e.g., default tempo)
  useEffect(() => {
    migrateLegacyOctaves();
    const settings = getSettings();
    const engine = getAudioEngine();

    if (typeof settings.defaultTempo === 'number' && Number.isFinite(settings.defaultTempo)) {
      setTempo(settings.defaultTempo);
    }
    if (settings.audioQuality) {
      engine.setAudioQuality(settings.audioQuality);
    }
  }, [setTempo]);

  const handleSpaceShortcut = useCallback(async () => {
    const engine = getAudioEngine();

    // Stop
    if (isPlaying) {
      engine.stop();
      setIsPlaying(false);
      setCurrentChordIndex(-1);
      return;
    }

    // Play
    const chords = currentProgression?.chords || [];
    if (chords.length === 0) return;

    setIsPlaying(true);
    try {
      const progressionOctave = currentProgression?.metadata?.octave ?? octave;
      await engine.playProgression(
        chords,
        tempo,
        isLooping,
        progressionOctave,
        currentProgression?.durations,
        playbackStyle
      );
    } catch (error) {
      console.error('Error playing progression (Space shortcut):', error);
      setIsPlaying(false);
      setCurrentChordIndex(-1);
      addToast({
        type: 'error',
        message: 'Playback failed — audio samples may not be loaded. Try again or switch instrument.',
      });
    }
  }, [addToast, currentProgression, isLooping, isPlaying, octave, playbackStyle, setCurrentChordIndex, setIsPlaying, tempo]);

  const handleLibraryShortcut = useCallback(() => {
    setLibraryOpen(true);
  }, [setLibraryOpen]);

  const handleSettingsShortcut = useCallback(() => {
    setSettingsOpen(true);
  }, [setSettingsOpen]);

  const handleEscapeShortcut = useCallback(() => {
    // Escape handling layer 3:
    // app-level shortcut no-ops while picker is open (state-driven, no DOM querying).
    if (isChordPickerOpen) return;
    setSettingsOpen(false);
    setLibraryOpen(false);
    setSidebarOpen(false);
  }, [isChordPickerOpen, setLibraryOpen, setSettingsOpen, setSidebarOpen]);

  const shortcuts = useMemo(
    () => [
      ...(shortcutsPaused
        ? []
        : [
            { key: ' ', action: handleSpaceShortcut },
            { key: 'l', action: handleLibraryShortcut },
            { key: 's', ctrl: true, action: handleSettingsShortcut },
            { key: 'z', ctrl: true, shift: false, action: undo },
            { key: 'z', ctrl: true, shift: true, action: redo },
            { key: 'y', ctrl: true, action: redo },
          ]),
      { key: 'escape', action: handleEscapeShortcut },
    ],
    [
      shortcutsPaused,
      handleEscapeShortcut,
      handleLibraryShortcut,
      handleSettingsShortcut,
      handleSpaceShortcut,
      undo,
      redo,
    ],
  );

  // Keyboard shortcuts
  useKeyboardShortcuts(shortcuts);

  // Load a progression shared via ?p=… once the vocabulary is there to check it.
  useEffect(() => {
    if (!model) return;
    const params = new URLSearchParams(window.location.search);
    if (!params.has('p')) return;

    const shared = decodeProgressionFromUrl();
    params.delete('p');
    const search = params.toString();
    window.history.replaceState({}, '', window.location.pathname + (search ? `?${search}` : '') + window.location.hash);

    const chords = Array.isArray(shared?.chords)
      ? shared.chords.slice(0, 32).map((chord) => modelService.toVocabToken(chord))
      : [];
    if (!chords.length || chords.includes(null)) {
      addToast({ type: 'error', message: 'This share link is broken or contains unknown chords.' });
      return;
    }

    if (shared.metadata.genre) setGenre(shared.metadata.genre);
    loadProgression({ chords, durations: shared.durations, metadata: shared.metadata });
    addToast({ type: 'success', message: 'Loaded shared progression!' });
  }, [model, addToast, loadProgression, setGenre]);

  return (
    <div className="min-h-screen">
      {/* Global Components */}
      <Toast />
      <Tutorial />
      <Settings isOpen={isSettingsOpen} onClose={() => setSettingsOpen(false)} />
      <ProgressionLibrary isOpen={isLibraryOpen} onClose={() => setLibraryOpen(false)} />
      <AdventureCompare />
      <ModelLoader />
      <Sidebar isOpen={isSidebarOpen} onClose={() => setSidebarOpen(false)} />

      {/* inert: while a modal is open, Tab and clicks cannot reach the page behind it. */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6" inert={isModalOpen}>
        <header className="pt-10 pb-10 flex flex-wrap items-end justify-between gap-6">
          <div>
            <h1 className="font-display text-6xl md:text-7xl leading-none">ChordAI</h1>
            <p className="mt-4 max-w-md text-lg leading-snug">
              Chord progressions from a neural network trained on 600,000+ songs. Pick a genre,
              generate, keep what sounds good.
            </p>
          </div>

          <nav className="flex flex-wrap items-center gap-2">
            {model && (
              <span className="mr-2 flex items-center gap-2 text-sm font-semibold">
                <span className="w-3 h-3 rounded-full bg-mint border-2 border-ink" />
                Model Ready
              </span>
            )}
            <button onClick={() => setSidebarOpen(true)} className="btn" title="History & Favorites">
              History
            </button>
            <button onClick={() => setLibraryOpen(true)} className="btn" title="Library (L)">
              Library
            </button>
            <button onClick={() => setSettingsOpen(true)} className="btn" title="Settings (Ctrl+S)">
              Settings
            </button>
          </nav>
        </header>

        <main className="pb-16">
          <div className="grid lg:grid-cols-3 gap-6 items-start">
            <div className="lg:col-span-1">
              <InputForm />
            </div>
            <div className="lg:col-span-2 space-y-6">
              <ProgressionDisplay />
              <ChordPlayer />
            </div>
          </div>

          <section className="mt-20">
            <h2 className="font-display text-3xl mb-8">How it works</h2>
            <ol className="grid md:grid-cols-3 gap-8">
              {[
                ['bg-sun', 'Choose settings', 'Set genre, adventure, count and octave. A start chord is optional.'],
                ['bg-powder', 'Generate', 'An LSTM network predicts the progression one chord at a time.'],
                ['bg-mint', 'Play and export', 'Listen, swap chords until it sits right, then export MIDI or PDF.'],
              ].map(([color, title, body], i) => (
                <li key={title} className="flex gap-4">
                  <span
                    className={`shrink-0 w-12 h-12 rounded-full border-2 border-ink ${color} flex items-center justify-center font-display text-2xl`}
                  >
                    {i + 1}
                  </span>
                  <div>
                    <h3 className="font-semibold text-lg">{title}</h3>
                    <p className="mt-1">{body}</p>
                  </div>
                </li>
              ))}
            </ol>
          </section>

          <footer className="mt-16 pt-6 border-t-2 border-ink/15 text-sm">
            Runs entirely in your browser with TensorFlow.js. Source on{' '}
            <a
              href="https://github.com/bufyyy/chordai"
              className="font-semibold underline underline-offset-4 decoration-2 hover:decoration-flame"
            >
              GitHub
            </a>
            .
          </footer>
        </main>
      </div>
    </div>
  );
}

export default App;
