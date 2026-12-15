import * as Tone from 'tone';
import { Chord, Note } from '@tonaljs/tonal';

/**
 * Match model vocabulary — same rule as modelService.formatChordForDisplay (s → # on root, not sus).
 */
function vocabChordToDisplay(raw) {
  if (!raw || typeof raw !== 'string') return raw;
  return raw.replace(/^([A-G]b?)s(?!us)/, '$1#');
}

/**
 * Spell chord tones in ascending MIDI order, root in scientific octave `octave` (C4 = 60).
 */
function noteNamesToAscendingMidi(noteNames, octave) {
  if (!noteNames?.length) return null;
  const rootChroma = Note.chroma(noteNames[0]);
  if (rootChroma === null || rootChroma === undefined) return null;
  const baseMidi = rootChroma + (octave + 1) * 12;
  const midis = [baseMidi];
  let prev = baseMidi;
  for (let i = 1; i < noteNames.length; i++) {
    const c = Note.chroma(noteNames[i]);
    if (c == null) continue;
    let candidate = c + (octave + 1) * 12;
    while (candidate <= prev) candidate += 12;
    midis.push(candidate);
    prev = candidate;
  }
  return midis.length ? midis : null;
}

/** Notes the hands must move between two voicings: each note to the nearest note of the other. */
function voicingDistance(a, b) {
  const reach = (from, to) => from.reduce((sum, x) => sum + Math.min(...to.map((y) => Math.abs(x - y))), 0);
  return reach(a, b) + reach(b, a);
}

/**
 * AudioEngine
 * Professional audio playback system with Tone.js
 */
export class AudioEngine {
  constructor() {
    this.synth = null;
    this.reverb = null;
    this.chorus = null;
    this.volume = null;
    this.sequence = null;
    this.isPlaying = false;
    this.isLooping = false;
    this.currentSynthType = 'acoustic-piano';
    this.currentChordIndex = -1;
    this.onChordChange = null;
    this.onPlaybackEnd = null;
    this.samplerLoaded = false;
    this.playbackStopTimeout = null;
    this.voiceLeading = true; // voice each chord close to the one before it

    // Initialize on first user interaction
    this.initialized = false;

    // Settings
    this.audioQuality = 'high';
  }

  applyAudioQuality(quality) {
    const q = quality === 'low' || quality === 'medium' || quality === 'high' ? quality : 'high';
    this.audioQuality = q;

    if (this.reverb) {
      this.reverb.decay = q === 'low' ? 1.5 : q === 'medium' ? 2.0 : 2.5;
      this.reverb.wet.value = q === 'low' ? 0.15 : q === 'medium' ? 0.25 : 0.3;
    }

    if (this.chorus) {
      this.chorus.wet.value = q === 'low' ? 0.1 : q === 'medium' ? 0.15 : 0.2;
    }
  }

  setAudioQuality(quality) {
    this.applyAudioQuality(quality);
  }

  /**
   * Initialize audio context (must be called after user gesture)
   */
  async initialize() {
    if (this.initialized) return;

    try {
      await Tone.start();

      // Create effects chain
      this.reverb = new Tone.Reverb({
        decay: 2.5,
        wet: 0.3,
      }).toDestination();

      this.chorus = new Tone.Chorus({
        frequency: 1.5,
        delayTime: 3.5,
        depth: 0.7,
        wet: 0.2,
      }).connect(this.reverb);

      this.volume = new Tone.Volume(-6).connect(this.chorus);

      // Create default synth
      await this.createSynth(this.currentSynthType);

      // Apply settings after nodes exist
      this.applyAudioQuality(this.audioQuality);

      this.initialized = true;
    } catch (error) {
      console.error('Error initializing audio:', error);
      throw error;
    }
  }

  /**
   * Create synthesizer based on type
   */
  async createSynth(type = 'acoustic-piano') {
    // Dispose old synth if exists
    if (this.synth) {
      this.synth.dispose();
    }

    switch (type) {
      case 'acoustic-piano': {
        this.samplerLoaded = false;
        this.synth = new Tone.Sampler({
          urls: {
            A1: 'A1.mp3',
            C2: 'C2.mp3',
            'D#2': 'Ds2.mp3',
            'F#2': 'Fs2.mp3',
            A2: 'A2.mp3',
            C3: 'C3.mp3',
            'D#3': 'Ds3.mp3',
            'F#3': 'Fs3.mp3',
            A3: 'A3.mp3',
            C4: 'C4.mp3',
            'D#4': 'Ds4.mp3',
            'F#4': 'Fs4.mp3',
            A4: 'A4.mp3',
            C5: 'C5.mp3',
            'D#5': 'Ds5.mp3',
            'F#5': 'Fs5.mp3',
            A5: 'A5.mp3',
            C6: 'C6.mp3',
            'D#6': 'Ds6.mp3',
            'F#6': 'Fs6.mp3',
            A6: 'A6.mp3',
            C7: 'C7.mp3',
            'D#7': 'Ds7.mp3',
            'F#7': 'Fs7.mp3',
            A7: 'A7.mp3',
            C8: 'C8.mp3',
          },
          // Bundled locally (public/samples/salamander) so the default
          // instrument loads without an internet connection.
          baseUrl: '/samples/salamander/',
          onload: () => {
            this.samplerLoaded = true;
          },
        }).connect(this.volume);
        try {
          if (typeof Tone.loaded === 'function') {
            await Tone.loaded();
            this.samplerLoaded = true;
          }
        } catch {
          // Some test mocks don't define Tone.loaded; sampler onload flag still handles readiness.
        }
        break;
      }

      case 'electric-piano':
        this.synth = new Tone.PolySynth(Tone.Synth, {
          oscillator: {
            type: 'triangle',
          },
          envelope: {
            attack: 0.008,
            decay: 0.3,
            sustain: 0.1,
            release: 2,
          },
        }).connect(this.volume);
        break;

      case 'pad':
        this.synth = new Tone.PolySynth(Tone.Synth, {
          oscillator: {
            type: 'sawtooth',
          },
          envelope: {
            attack: 0.5,
            decay: 0.3,
            sustain: 0.8,
            release: 3,
          },
        }).connect(this.volume);
        break;

      case 'synth-lead':
        this.synth = new Tone.PolySynth(Tone.Synth, {
          oscillator: {
            type: 'square',
          },
          envelope: {
            attack: 0.02,
            decay: 0.2,
            sustain: 0.3,
            release: 1,
          },
        }).connect(this.volume);
        break;

      case 'organ':
        this.synth = new Tone.PolySynth(Tone.Synth, {
          oscillator: { type: 'sine', partialCount: 3 },
          envelope: { attack: 0.05, decay: 0.1, sustain: 0.9, release: 0.4 },
        }).connect(this.volume);
        this.samplerLoaded = true;
        break;

      case 'strings':
        this.synth = new Tone.PolySynth(Tone.Synth, {
          oscillator: { type: 'sawtooth' },
          envelope: { attack: 0.8, decay: 0.3, sustain: 0.7, release: 3.0 },
        }).connect(this.volume);
        this.samplerLoaded = true;
        break;

      case 'electric':
        this.synth = new Tone.PolySynth(Tone.FMSynth, {
          harmonicity: 3,
          modulationIndex: 10,
          envelope: {
            attack: 0.01,
            decay: 0.3,
            sustain: 0.2,
            release: 1.5,
          },
          modulation: {
            type: 'square',
          },
        }).connect(this.volume);
        this.samplerLoaded = true;
        break;

      default:
        await this.createSynth('acoustic-piano');
        return;
    }

    if (type !== 'acoustic-piano') {
      this.samplerLoaded = true;
    }
    this.currentSynthType = type;
  }

  async waitForSamplerReady(timeoutMs = 5000) {
    if (this.currentSynthType !== 'acoustic-piano' || this.samplerLoaded) return true;

    const start = Date.now();
    while (!this.samplerLoaded && Date.now() - start < timeoutMs) {
      await new Promise((resolve) => setTimeout(resolve, 25));
    }
    return this.samplerLoaded;
  }

  /**
   * Change synthesizer type
   */
  async changeSynthType(type) {
    await this.initialize();
    await this.createSynth(type);
  }

  /**
   * Set volume (-60 to 0 dB)
   */
  setVolume(db) {
    if (this.volume) {
      this.volume.volume.value = db;
    }
  }

  /**
   * Chord name to ascending MIDI notes, root in scientific `octave` (C4 = 60).
   * Empty for a chord Tonal can't read.
   */
  chordToMidi(chordName, octave = 3) {
    return noteNamesToAscendingMidi(Chord.get(vocabChordToDisplay(chordName)).notes, octave) ?? [];
  }

  /**
   * MIDI notes for every chord. With `smooth`, each chord takes the inversion
   * nearest the chord before it (C F G → C, F/C, G/B), as a pianist would
   * play it. Candidates are built from root position at `octave`, so the
   * register stays put however long the progression is.
   */
  voiceProgression(chords, octave = 3, smooth = this.voiceLeading) {
    let prev = [];
    return chords.map((chord) => {
      const root = this.chordToMidi(chord, octave);
      if (!smooth || !prev.length || !root.length) return (prev = root);

      let best = root;
      let bestCost = voicingDistance(root, prev);
      for (let k = 1; k < root.length; k++) {
        // Inversion k: the lowest k tones go up an octave; also try it an octave down.
        const up = [...root.slice(k), ...root.slice(0, k).map((m) => m + 12)].sort((x, y) => x - y);
        for (const voicing of [up, up.map((m) => m - 12)]) {
          const cost = voicingDistance(voicing, prev);
          if (cost < bestCost) {
            best = voicing;
            bestCost = cost;
          }
        }
      }
      return (prev = best);
    });
  }

  /**
   * Convert MIDI notes to frequency
   */
  midiToFrequency(midi) {
    return Tone.Frequency(midi, 'midi').toFrequency();
  }

  /**
   * Play a single chord
   */
  async playChord(chordName, duration = '2n', octave = 3, midiNotes = this.chordToMidi(chordName, octave)) {
    await this.initialize();
    const samplerReady = await this.waitForSamplerReady();
    if (this.currentSynthType === 'acoustic-piano' && !samplerReady) {
      // Throw instead of silently skipping so callers can reset UI state.
      throw new Error('Piano samples are not loaded yet');
    }

    const frequencies = midiNotes.map(midi => this.midiToFrequency(midi));

    this.synth.triggerAttackRelease(frequencies, duration);
  }

  /**
   * Play chord progression
   */
  async playProgression(chords, tempo = 120, loop = false, octave = 3, durations = null, arpeggio = false) {
    await this.initialize();
    const samplerReady = await this.waitForSamplerReady();
    if (this.currentSynthType === 'acoustic-piano' && !samplerReady) {
      // Throw instead of silently skipping: a silent return left the store's
      // isPlaying stuck on true with no sound and no feedback.
      throw new Error('Piano samples are not loaded yet');
    }

    if (chords.length === 0) {
      throw new Error('No chords to play');
    }

    // Stop any existing playback
    this.stop();

    this.isPlaying = true;
    this.isLooping = loop;
    Tone.getTransport().bpm.value = tempo;

    const safeDurations = chords.map((_, index) => {
      const beats = Number(durations?.[index]);
      if (!Number.isFinite(beats)) return 4;
      return Math.max(1, Math.min(8, beats));
    });

    const events = [];
    let currentBeat = 0;
    const secondsPerBeat = 60 / tempo;
    for (let index = 0; index < chords.length; index++) {
      const beats = safeDurations[index];
      events.push({
        time: currentBeat * secondsPerBeat,
        chord: chords[index],
        index,
        beats,
      });
      currentBeat += beats;
    }
    const totalBeats = currentBeat;
    const voicings = this.voiceProgression(chords, octave);

    // Create variable-timing part (per-chord beats). Part converts event times
    // to ticks, so tempo changes mid-playback move the events; note lengths and
    // the end-of-playback timer below are therefore computed from the live BPM.
    this.sequence = new Tone.Part(
      (time, event) => {
        const midiNotes = voicings[event.index];
        const chordSeconds = (60 / Tone.getTransport().bpm.value) * event.beats;

        if (arpeggio && midiNotes.length > 0) {
          // Roll the chord tones across its duration, ascending. At least one
          // note per beat (and never fewer than the chord's notes), so every
          // chord arpeggiates fully regardless of length. Notes overlap
          // (~1.8 steps) for a legato, flowing feel; a second pass climbs an
          // octave so longer chords keep rising rather than looping flatly.
          const n = midiNotes.length;
          const stepCount = Math.max(event.beats, n);
          const stepSeconds = chordSeconds / stepCount;
          for (let k = 0; k < stepCount; k++) {
            const octaveLift = Math.min(Math.floor(k / n), 1) * 12;
            const freq = this.midiToFrequency(midiNotes[k % n] + octaveLift);
            this.synth.triggerAttackRelease(freq, stepSeconds * 1.8, time + k * stepSeconds);
          }
        } else {
          // Block chord: strike all tones together, holding nearly the full
          // beat span so there is no audible gap.
          const frequencies = midiNotes.map(midi => this.midiToFrequency(midi));
          this.synth.triggerAttackRelease(frequencies, chordSeconds * 0.98, time);
        }

        // Update current chord index on the main thread
        Tone.getDraw().schedule(() => {
          this.currentChordIndex = event.index;
          if (this.onChordChange) {
            this.onChordChange(event.index);
          }
        }, time);

        // The last chord of a pass arms the end of playback, unless looping
        // (checked again when it fires, since loop can be toggled meanwhile).
        if (event.index === chords.length - 1 && !this.isLooping) {
          clearTimeout(this.playbackStopTimeout);
          const untilEndMs = (time - Tone.immediate() + chordSeconds) * 1000 + 500;
          this.playbackStopTimeout = setTimeout(() => {
            if (!this.isPlaying || this.isLooping) return;
            this.stop();
            if (this.onPlaybackEnd) {
              this.onPlaybackEnd();
            }
          }, untilEndMs);
        }
      },
      events
    );

    this.sequence.loop = loop;
    this.sequence.loopEnd = totalBeats * secondsPerBeat;
    this.sequence.start(0);

    Tone.getTransport().start();
  }

  /**
   * Stop playback
   */
  stop() {
    if (this.playbackStopTimeout) {
      clearTimeout(this.playbackStopTimeout);
      this.playbackStopTimeout = null;
    }

    Tone.getTransport().stop();
    Tone.getTransport().cancel();

    if (this.sequence) {
      this.sequence.stop();
      this.sequence.dispose();
      this.sequence = null;
    }

    this.isPlaying = false;
    this.currentChordIndex = -1;

    if (this.onChordChange) {
      this.onChordChange(-1);
    }
  }

  /**
   * Set tempo (BPM)
   */
  setTempo(bpm) {
    Tone.getTransport().bpm.value = bpm;
  }

  /**
   * Toggle loop
   */
  toggleLoop() {
    this.isLooping = !this.isLooping;
    if (this.sequence) {
      this.sequence.loop = this.isLooping;
    }
    return this.isLooping;
  }

  /**
   * Export progression to MIDI file.
   * options: { durations, octave, tempo, arpeggio } so the exported file
   * matches what the user set/heard (per-chord beats, octave, BPM, arpeggio).
   */
  exportToMidi(chords, fileName = 'progression.mid', options = {}) {
    try {
      const midiData = this.createMidiData(chords, options);
      const midiBlob = this.midiDataToBlob(midiData);

      // Download
      const url = URL.createObjectURL(midiBlob);
      const a = document.createElement('a');
      a.href = url;
      a.download = fileName;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);

    } catch (error) {
      console.error('Error exporting MIDI:', error);
      throw error;
    }
  }

  /**
   * Create MIDI data from chords.
   *
   * Builds an absolute-tick note-event list (so per-chord beat durations,
   * octave, tempo and arpeggio articulation are all honored), then emits a
   * single MIDI track with proper delta times. Block mode strikes all chord
   * tones together for the chord's beat span; arpeggio mode rolls them
   * ascending across that span (mirroring playProgression).
   */
  createMidiData(chords, options = {}) {
    const { durations = null, octave = 3, tempo = 120, arpeggio = false } = options;

    const ticksPerBeat = 480;
    const microsecondsPerQuarter = Math.max(1, Math.round(60000000 / (tempo || 120)));

    // MIDI header
    const header = [
      0x4D, 0x54, 0x68, 0x64, // "MThd"
      0x00, 0x00, 0x00, 0x06, // Header length
      0x00, 0x00, // Format 0
      0x00, 0x01, // One track
      (ticksPerBeat >> 8) & 0xFF, ticksPerBeat & 0xFF, // Ticks per beat
    ];

    // Build absolute-tick note events across the whole progression.
    const noteEvents = []; // { tick, type: 'on' | 'off', note }
    let cursorTick = 0;
    const voicings = this.voiceProgression(chords, octave);

    chords.forEach((chord, index) => {
      const rawBeats = Number(durations?.[index]);
      const beats = Number.isFinite(rawBeats) ? Math.max(1, Math.min(8, rawBeats)) : 4;
      const durationTicks = Math.round(beats * ticksPerBeat);
      const midiNotes = voicings[index];

      if (arpeggio && midiNotes.length > 0) {
        const n = midiNotes.length;
        const stepCount = Math.max(beats, n);
        const stepTicks = durationTicks / stepCount;
        for (let k = 0; k < stepCount; k++) {
          const octaveLift = Math.min(Math.floor(k / n), 1) * 12;
          const note = midiNotes[k % n] + octaveLift;
          const onTick = Math.round(cursorTick + k * stepTicks);
          // ~full step, no overlap → clean, valid sequential notes
          const offTick = Math.round(cursorTick + k * stepTicks + stepTicks * 0.98);
          noteEvents.push({ tick: onTick, type: 'on', note });
          noteEvents.push({ tick: offTick, type: 'off', note });
        }
      } else {
        midiNotes.forEach((note) => {
          noteEvents.push({ tick: cursorTick, type: 'on', note });
          noteEvents.push({ tick: cursorTick + durationTicks, type: 'off', note });
        });
      }

      cursorTick += durationTicks;
    });

    // Order by time; at equal ticks emit note-offs before note-ons.
    noteEvents.sort((a, b) => a.tick - b.tick || (a.type === 'off' ? -1 : 1));

    // Emit track events with delta times.
    const events = [];
    events.push(
      0x00, 0xFF, 0x51, 0x03, // delta, meta, tempo, length
      (microsecondsPerQuarter >> 16) & 0xFF,
      (microsecondsPerQuarter >> 8) & 0xFF,
      microsecondsPerQuarter & 0xFF
    );

    let lastTick = 0;
    for (const ev of noteEvents) {
      const delta = Math.max(0, ev.tick - lastTick);
      lastTick = ev.tick;
      const status = ev.type === 'on' ? 0x90 : 0x80;
      const velocity = ev.type === 'on' ? 0x64 : 0x40;
      const note = Math.max(0, Math.min(127, ev.note));
      events.push(...this.encodeVariableLength(delta), status, note, velocity);
    }

    // End of track
    events.push(0x00, 0xFF, 0x2F, 0x00);

    // Track header
    const trackHeader = [
      0x4D, 0x54, 0x72, 0x6B, // "MTrk"
      (events.length >> 24) & 0xFF,
      (events.length >> 16) & 0xFF,
      (events.length >> 8) & 0xFF,
      events.length & 0xFF,
    ];

    return new Uint8Array([...header, ...trackHeader, ...events]);
  }

  /**
   * Encode variable length value for MIDI
   */
  encodeVariableLength(value) {
    const bytes = [];
    bytes.push(value & 0x7F);

    value >>= 7;
    while (value > 0) {
      bytes.unshift((value & 0x7F) | 0x80);
      value >>= 7;
    }

    return bytes;
  }

  /**
   * Convert MIDI data to Blob
   */
  midiDataToBlob(data) {
    return new Blob([data], { type: 'audio/midi' });
  }

  /**
   * Get current playback state
   */
  getState() {
    return {
      isPlaying: this.isPlaying,
      isLooping: this.isLooping,
      currentChordIndex: this.currentChordIndex,
      synthType: this.currentSynthType,
      initialized: this.initialized,
    };
  }

  /**
   * Cleanup
   */
  dispose() {
    this.stop();

    if (this.synth) this.synth.dispose();
    if (this.reverb) this.reverb.dispose();
    if (this.chorus) this.chorus.dispose();
    if (this.volume) this.volume.dispose();

    this.initialized = false;
  }
}

// Singleton instance
let audioEngineInstance = null;

export function getAudioEngine() {
  if (!audioEngineInstance) {
    audioEngineInstance = new AudioEngine();
  }
  return audioEngineInstance;
}

export default AudioEngine;
