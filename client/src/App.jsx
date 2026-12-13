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
import { getSettings } from './utils/storage';

function App() {
  const {
    isModelLoading,
    model,
    isSettingsOpen,
    isLibraryOpen,
    isSidebarOpen,
    isChordPickerOpen,
    setSettingsOpen,
    setLibraryOpen,
    setSidebarOpen,
    addToast,
    isPlaying,
    isLooping,
    isArpeggio,
    setIsPlaying,
    currentProgression,
    tempo,
    setTempo,
    octave,
    setGenre,
    setOctave,
    setCount,
    setDetectedKey,
    setCurrentProgression,
    setCurrentChordIndex,
  } = useStore();

  const isDemoMode = model === 'DEMO_MODE';

  // Hydrate settings on app load (e.g., default tempo)
  useEffect(() => {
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
      const progressionOctave = currentProgression?.metadata?.octave ?? octave ?? 4;
      await engine.playProgression(
        chords,
        tempo,
        isLooping,
        progressionOctave,
        currentProgression?.durations,
        isArpeggio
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
  }, [addToast, currentProgression, isArpeggio, isLooping, isPlaying, octave, setCurrentChordIndex, setIsPlaying, tempo]);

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
  }, [isChordPickerOpen, setLibraryOpen, setSettingsOpen]);

  const shortcuts = useMemo(
    () => [
      { key: ' ', action: handleSpaceShortcut },
      { key: 'l', action: handleLibraryShortcut },
      { key: 's', ctrl: true, action: handleSettingsShortcut },
      { key: 'escape', action: handleEscapeShortcut },
    ],
    [
      handleEscapeShortcut,
      handleLibraryShortcut,
      handleSettingsShortcut,
      handleSpaceShortcut,
    ],
  );

  // Keyboard shortcuts
  useKeyboardShortcuts(shortcuts);

  // Check for shared progression in URL
  useEffect(() => {
    const checkSharedProgression = async () => {
      const params = new URLSearchParams(window.location.search);
      if (params.has('p')) {
        try {
          const { decodeProgressionFromUrl } = await import('./utils/exportUtils');
          const progression = decodeProgressionFromUrl();

          if (progression) {
            const { chords, metadata = {} } = progression;

            // Shared URLs currently don't include octave, so fall back to the current setting.
            const nextMetadata = {
              ...metadata,
              octave: metadata.octave ?? octave,
            };

            // Update input + display state so the loaded progression shows immediately.
            if (metadata.genre) setGenre(metadata.genre);
            if (nextMetadata.octave) setOctave(nextMetadata.octave);
            setCount(Array.isArray(chords) ? chords.length : 4);
            setDetectedKey(metadata.key ?? null);
            setCurrentChordIndex(-1);
            setIsPlaying(false);
            setCurrentProgression({
              chords: Array.isArray(chords) ? chords : [],
              metadata: nextMetadata,
            });

            addToast({
              type: 'success',
              message: 'Loaded shared progression!',
            });

            // Prevent re-processing if React re-renders the effect.
            params.delete('p');
            const newSearch = params.toString();
            const newUrl =
              window.location.pathname +
              (newSearch ? `?${newSearch}` : '') +
              window.location.hash;
            window.history.replaceState({}, '', newUrl);
          }
        } catch (error) {
          console.error('Failed to load shared progression:', error);
        }
      }
    };

    checkSharedProgression();
  }, [
    addToast,
    octave,
    setCount,
    setDetectedKey,
    setCurrentProgression,
    setCurrentChordIndex,
    setGenre,
    setIsPlaying,
    setOctave,
  ]);

  return (
    <div className="min-h-screen">
      {isDemoMode && !isModelLoading && (
        <div className="fixed top-4 left-1/2 -translate-x-1/2 z-50 animate-fade-in px-5 py-2 rounded-full bg-sun border-2 border-ink shadow-hard-sm text-sm font-semibold whitespace-nowrap">
          Demo mode: the model didn&apos;t load, so progressions are mock data
        </div>
      )}

      {/* Global Components */}
      <Toast />
      <Tutorial />
      <Settings isOpen={isSettingsOpen} onClose={() => setSettingsOpen(false)} />
      <ProgressionLibrary isOpen={isLibraryOpen} onClose={() => setLibraryOpen(false)} />
      <AdventureCompare />
      <ModelLoader />
      <Sidebar isOpen={isSidebarOpen} onClose={() => setSidebarOpen(false)} />

      <div className="max-w-7xl mx-auto px-4 sm:px-6">
        <header className="pt-10 pb-10 flex flex-wrap items-end justify-between gap-6">
          <div>
            <h1 className="font-display text-6xl md:text-7xl leading-none">ChordAI</h1>
            <p className="mt-4 max-w-md text-lg leading-snug">
              Chord progressions from a neural network trained on 600,000+ songs. Pick a genre,
              generate, keep what sounds good.
            </p>
          </div>

          <nav className="flex flex-wrap items-center gap-2">
            {!isModelLoading && !isDemoMode && (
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
