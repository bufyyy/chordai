import { useEffect, useState, useMemo } from 'react';
import useStore from '../store/useStore';
import { getAudioEngine } from '../services/audioEngine';
import modelService from '../services/modelService';
import { sectionStyle, sectionNameByIndex } from '../constants/songStructure';
import PianoKeyboard from './PianoKeyboard';

const EMPTY_CHORDS = [];

const ChordPlayer = () => {
  const {
    currentProgression,
    isPlaying,
    isLooping,
    tempo,
    currentChordIndex,
    playbackStyle,
    rhythm,
    voiceLeading,
    setIsPlaying,
    setIsLooping,
    setPlaybackStyle,
    toggleRhythm,
    setVoiceLeading,
    setTempo,
    setCurrentChordIndex,
    addToast,
  } = useStore();

  const [synthType, setSynthType] = useState('acoustic-piano');
  const [volume, setVolume] = useState(-6);
  const [audioEngine, setAudioEngine] = useState(null);
  // Index of the chord last previewed via the individual-chord buttons, so the
  // keyboard lights up even when not running full playback.
  const [previewIndex, setPreviewIndex] = useState(-1);
  const [isRendering, setIsRendering] = useState(false);

  useEffect(() => {
    const engine = getAudioEngine();
    setAudioEngine(engine);

    // Set up callbacks
    engine.onChordChange = (index) => {
      setCurrentChordIndex(index);
    };

    engine.onPlaybackEnd = () => {
      setIsPlaying(false);
      setCurrentChordIndex(-1);
    };

    return () => {
      engine.stop();
    };
  }, [setCurrentChordIndex, setIsPlaying]);

  // The Space shortcut and the A/B compare play through the engine too.
  // Rhythm parts are read as each note sounds, so they switch live.
  useEffect(() => {
    const engine = getAudioEngine();
    engine.voiceLeading = voiceLeading;
    engine.rhythm = rhythm;
  }, [voiceLeading, rhythm]);

  const handlePlay = async () => {
    if (!audioEngine || !currentProgression || !currentProgression.chords || currentProgression.chords.length === 0) return;

    try {
      setIsPlaying(true);
      const progressionOctave = currentProgression?.metadata?.octave ?? 3;
      await audioEngine.playProgression(
        currentProgression.chords,
        tempo,
        isLooping,
        progressionOctave,
        currentProgression.durations,
        playbackStyle
      );
    } catch (error) {
      console.error('Error playing progression:', error);
      setIsPlaying(false);
      setCurrentChordIndex(-1);
      addToast({
        type: 'error',
        message: 'Playback failed — audio samples may not be loaded. Try again or switch instrument.',
      });
    }
  };

  const handleStop = () => {
    if (audioEngine) {
      audioEngine.stop();
      setIsPlaying(false);
      setCurrentChordIndex(-1);
    }
  };

  const handlePlayChord = async (index) => {
    if (!audioEngine || isPlaying) return;

    setPreviewIndex(index);
    try {
      await audioEngine.playChord(chords[index], '2n', keyboardOctave, voicings[index]);
    } catch (error) {
      console.error('Error playing chord:', error);
      addToast({
        type: 'error',
        message: 'Could not play chord — audio samples may not be loaded.',
      });
    }
  };

  const handleSynthChange = async (newType) => {
    if (!audioEngine) return;

    try {
      await audioEngine.changeSynthType(newType);
      setSynthType(newType);
    } catch (error) {
      console.error('Error changing synth:', error);
    }
  };

  const handleVolumeChange = (newVolume) => {
    if (!audioEngine) return;
    audioEngine.setVolume(newVolume);
    setVolume(newVolume);
  };

  const handleTempoChange = (newTempo) => {
    if (audioEngine) {
      audioEngine.setTempo(newTempo);
    }
    setTempo(newTempo);
  };

  const handleLoopToggle = () => {
    if (!audioEngine) return;
    const newLoopState = audioEngine.toggleLoop();
    setIsLooping(newLoopState);
  };

  // Exports match what plays: durations, octave, tempo and style.
  const exportOptions = () => ({
    durations: currentProgression.durations,
    octave: currentProgression.metadata?.octave ?? 3,
    tempo,
    style: playbackStyle,
  });

  const handleExportWav = async () => {
    if (!audioEngine || !hasChords || isRendering) return;
    setIsRendering(true);
    try {
      await audioEngine.exportToWav(chords, `progression_${Date.now()}.wav`, exportOptions());
      addToast({ type: 'success', message: 'WAV exported' });
    } catch (error) {
      console.error('Error exporting WAV:', error);
      addToast({ type: 'error', message: 'Failed to export WAV file' });
    } finally {
      setIsRendering(false);
    }
  };

  const handleExportMidi = () => {
    if (!audioEngine || !hasChords) return;

    try {
      audioEngine.exportToMidi(chords, `progression_${Date.now()}.mid`, exportOptions());
      const backing = ['bass', 'drums'].filter((part) => rhythm[part]);
      addToast({
        type: 'success',
        message: backing.length ? `MIDI exported with ${backing.join(' and ')}` : 'MIDI exported',
      });
    } catch (error) {
      console.error('Error exporting MIDI:', error);
      addToast({ type: 'error', message: 'Failed to export MIDI file' });
    }
  };

  const synthTypes = [
    { value: 'acoustic-piano', label: 'Piano' },
    { value: 'electric-piano', label: 'EP' },
    { value: 'pad', label: 'Pad' },
    { value: 'organ', label: 'Organ' },
    { value: 'strings', label: 'Strings' },
    { value: 'synth-lead', label: 'Synth' },
    { value: 'electric', label: 'Electric' },
  ];

  const chords = currentProgression?.chords ?? EMPTY_CHORDS;
  const hasChords = chords.length > 0;

  // Resolve the section label for the chord currently playing (full-song mode).
  const sectionNames = sectionNameByIndex(currentProgression?.sections, chords.length);
  const currentSectionName =
    currentChordIndex >= 0 ? sectionNames[currentChordIndex] : null;
  const currentSection = currentSectionName ? sectionStyle(currentSectionName) : null;

  // The notes each chord is played with (voice-led or root position).
  const keyboardOctave = currentProgression?.metadata?.octave ?? 3;
  const voicings = useMemo(
    () => getAudioEngine().voiceProgression(chords, keyboardOctave, voiceLeading),
    [chords, keyboardOctave, voiceLeading]
  );
  // The keyboard starts at the C below the progression's lowest note, so the
  // inversions show where they are really played.
  const lowestNote = Math.min(...voicings.flat());
  const keyboardBase = Number.isFinite(lowestNote) ? Math.floor(lowestNote / 12) * 12 : (keyboardOctave + 1) * 12;

  // Keyboard visualizer: show the playing chord, else the last previewed one.
  const keyboardIndex = isPlaying && currentChordIndex >= 0 ? currentChordIndex : previewIndex;
  const keyboardChord = chords[keyboardIndex];
  const keyboardMidi = voicings[keyboardIndex] ?? [];

  return (
    <div className="panel">
      <h2 className="font-display text-2xl mb-6">Playback</h2>

      {!hasChords ? (
        <p className="text-ink/70">Generate a progression first to enable playback.</p>
      ) : (
        <div className="space-y-7">
          <div className="flex gap-3">
            <button
              onClick={isPlaying ? handleStop : handlePlay}
              disabled={isRendering}
              className={`btn btn-primary flex-1 py-4 text-lg ${isPlaying ? 'bg-cherry text-white' : ''}`}
            >
              {isPlaying ? (
                <>
                  <svg className="w-6 h-6" fill="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                    <path d="M6 4h4v16H6V4zm8 0h4v16h-4V4z" />
                  </svg>
                  Stop
                </>
              ) : (
                <>
                  <svg className="w-6 h-6" fill="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                    <path d="M8 5v14l11-7z" />
                  </svg>
                  Play progression
                </>
              )}
            </button>

            <button
              onClick={handleLoopToggle}
              aria-pressed={isLooping}
              className={`btn px-5 ${isLooping ? 'is-on' : ''}`}
              title="Toggle loop"
              aria-label="Toggle loop"
            >
              <svg className="w-6 h-6" fill="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                <path d="M7 7h10v3l4-4-4-4v3H5v6h2V7zm10 10H7v-3l-4 4 4 4v-3h12v-6h-2v4z" />
              </svg>
            </button>
          </div>

          {isPlaying && currentChordIndex >= 0 && (
            <div className="animate-fade-in">
              <div className="flex items-center gap-3 text-sm font-semibold">
                <span>
                  Playing chord {currentChordIndex + 1} of {chords.length}
                  {isLooping && ', looping'}
                </span>
                {currentSection && (
                  <span className={`ml-auto px-2.5 py-0.5 rounded-full text-xs border-2 ${currentSection.pill}`}>
                    {currentSection.label}
                  </span>
                )}
              </div>
              <div className="mt-2 h-2 rounded-full bg-ink/10 overflow-hidden">
                <div
                  className="h-full bg-flame transition-all duration-300"
                  style={{ width: `${((currentChordIndex + 1) / chords.length) * 100}%` }}
                />
              </div>
            </div>
          )}

          <div>
            <div className="flex items-center justify-between mb-2">
              <span className="label mb-0">Notes</span>
              {keyboardChord && (
                <span className="font-display text-xl">{modelService.formatChordWithSymbols(keyboardChord)}</span>
              )}
            </div>
            <div className="rounded-2xl bg-blush-soft p-3">
              <div className="max-w-md mx-auto">
                <PianoKeyboard activeMidi={keyboardMidi} baseMidi={keyboardBase} />
              </div>
              {!keyboardChord && (
                <p className="text-center text-sm mt-2">
                  Play the progression or tap a chord to see its notes.
                </p>
              )}
            </div>
          </div>

          <div>
            <span className="label">Play single chords</span>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
              {chords.map((chord, index) => (
                <button
                  key={index}
                  onClick={() => handlePlayChord(index)}
                  disabled={isPlaying}
                  className={`px-4 py-3 rounded-xl border-2 border-ink font-display text-xl transition-colors hover:bg-sun disabled:cursor-not-allowed ${
                    currentChordIndex === index && isPlaying ? 'bg-flame' : 'bg-white disabled:opacity-50'
                  }`}
                >
                  {modelService.formatChordWithSymbols(chord)}
                </button>
              ))}
            </div>
          </div>

          <div className="grid sm:grid-cols-2 gap-6">
            <div>
              <span className="label">Playback style</span>
              <div className="inline-flex flex-wrap rounded-3xl border-2 border-ink p-1">
                {[
                  { value: 'chords', label: 'Chords', hint: 'All notes together' },
                  { value: 'strum', label: 'Strum', hint: 'Down and up strums on a steady eighth-note pattern' },
                  { value: 'arpeggio', label: 'Arpeggio', hint: 'Notes rolled upward one by one' },
                  { value: 'updown', label: 'Up & down', hint: 'Eighth notes up the chord and back down' },
                ].map((opt) => {
                  const active = playbackStyle === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => setPlaybackStyle(opt.value)}
                      disabled={isPlaying}
                      aria-pressed={active}
                      data-testid={`playback-style-${opt.value}`}
                      title={opt.hint}
                      className={`px-4 py-1.5 rounded-full text-sm font-semibold transition-colors disabled:opacity-50 disabled:cursor-not-allowed ${
                        active ? 'bg-ink text-white' : 'hover:bg-blush-soft'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
              <div className="mt-3">
                <button
                  type="button"
                  onClick={() => setVoiceLeading(!voiceLeading)}
                  disabled={isPlaying}
                  aria-pressed={voiceLeading}
                  data-testid="voice-leading"
                  title="Play each chord in the inversion closest to the one before it"
                  className={`btn px-4 py-1.5 text-sm ${voiceLeading ? 'is-on' : ''}`}
                >
                  Smooth voice leading
                </button>
              </div>
            </div>

            <div>
              <span className="label">Instrument</span>
              <div className="flex flex-wrap gap-2">
                {synthTypes.map((type) => (
                  <button
                    key={type.value}
                    onClick={() => handleSynthChange(type.value)}
                    disabled={isPlaying}
                    aria-pressed={synthType === type.value}
                    className={`btn px-3 py-1 text-sm ${synthType === type.value ? 'is-on' : ''}`}
                  >
                    {type.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div>
            <span className="label">Rhythm section</span>
            <div className="flex flex-wrap gap-2">
              {[
                { part: 'drums', label: 'Drums', hint: 'Kick, snare and hi-hat' },
                { part: 'bass', label: 'Bass', hint: 'Root notes on every other beat' },
                { part: 'metronome', label: 'Metronome', hint: 'A click on every beat, accented on the bar' },
              ].map(({ part, label, hint }) => (
                <button
                  key={part}
                  type="button"
                  onClick={() => toggleRhythm(part)}
                  aria-pressed={rhythm[part]}
                  data-testid={`rhythm-${part}`}
                  title={hint}
                  className={`btn px-3 py-1 text-sm ${rhythm[part] ? 'is-on' : ''}`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid sm:grid-cols-2 gap-6">
            <div>
              <label htmlFor="tempo" className="label flex justify-between">
                <span>Tempo</span>
                <span className="tabular-nums">{tempo} BPM</span>
              </label>
              <input
                id="tempo"
                type="range"
                min="60"
                max="180"
                value={tempo}
                onChange={(e) => handleTempoChange(Number(e.target.value))}
                className="slider"
              />
              <div className="flex justify-between text-xs text-ink/70 mt-1">
                <span>60</span>
                <span>120</span>
                <span>180</span>
              </div>
            </div>

            <div>
              <label htmlFor="volume" className="label flex justify-between">
                <span>Volume</span>
                <span className="tabular-nums">{Math.round(((volume + 60) / 60) * 100)}%</span>
              </label>
              <input
                id="volume"
                type="range"
                min="-60"
                max="0"
                value={volume}
                onChange={(e) => handleVolumeChange(Number(e.target.value))}
                className="slider"
              />
              <div className="flex justify-between text-xs text-ink/70 mt-1">
                <span>0%</span>
                <span>50%</span>
                <span>100%</span>
              </div>
            </div>
          </div>

          <div className="grid sm:grid-cols-2 gap-3">
            {[
              { label: 'Export MIDI', onClick: handleExportMidi, disabled: false },
              {
                label: isRendering ? 'Rendering audio…' : 'Export WAV',
                onClick: handleExportWav,
                disabled: isPlaying || isRendering,
                title: 'Render the progression as it sounds now: instrument, style and rhythm section',
              },
            ].map(({ label, onClick, disabled, title }) => (
              <button key={label} onClick={onClick} disabled={disabled} title={title} className="btn w-full py-3">
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4"
                  />
                </svg>
                {label}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

export default ChordPlayer;
