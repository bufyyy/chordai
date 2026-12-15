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

/** Beats a chord lasts: its saved duration clamped to 1–8, else a bar of 4. */
function chordBeats(duration) {
  const beats = Number(duration);
  return Number.isFinite(beats) ? Math.max(1, Math.min(8, beats)) : 4;
}

/**
 * The keys part of one chord in a playback style, as { at, length, note, velocity }
 * with times in beats from the chord's start. No note rings past the chord.
 */
export function styleNotes(voicing, beats, style = 'chords') {
  const n = voicing.length;
  if (!n) return [];
  const notes = [];
  const add = (at, note, length, velocity = 1) =>
    notes.push({ at, note, length: Math.min(length, beats - at), velocity, part: 'keys' });

  if (style === 'strum') {
    // Eighth-note strums on the "D - D U - U D U" pattern, repeating each bar of
    // the chord. Down strokes roll low to high, lighter up strokes high to low;
    // each strum rings until the next one.
    const strums = [];
    for (let e = 0; e < beats * 2; e++) {
      const stroke = 'D-DU-UDU'[e % 8];
      if (stroke !== '-') strums.push({ at: e / 2, down: stroke === 'D' });
    }
    strums.forEach(({ at, down }, i) => {
      const until = strums[i + 1]?.at ?? beats;
      (down ? voicing : [...voicing].reverse()).forEach((note, k) =>
        add(at + k * 0.03, note, until - at - k * 0.03, down ? 1 : 0.6)
      );
    });
  } else if (style === 'arpeggio') {
    // Roll the tones upward, at least one per beat; a second pass climbs an
    // octave so long chords keep rising. Notes overlap for a legato feel.
    const steps = Math.max(beats, n);
    const step = beats / steps;
    for (let k = 0; k < steps; k++) add(k * step, voicing[k % n] + Math.min(Math.floor(k / n), 1) * 12, step * 1.8);
  } else if (style === 'updown') {
    // Eighth notes up through the chord and its top octave, then back down.
    const tones = [...voicing, voicing[0] + 12];
    const path = [...tones.keys(), ...[...tones.keys()].slice(1, -1).reverse()];
    for (let e = 0; e < beats * 2; e++) add(e / 2, tones[path[e % path.length]], 0.75);
  } else {
    voicing.forEach((note) => add(0, note, beats));
  }
  return notes;
}

/**
 * Metronome, drums and bass under one chord starting at progression beat
 * `startBeat` (bars are counted from the first chord). Drum and click notes
 * use General MIDI drum numbers: 36 kick, 38 snare, 42 closed hat.
 */
export function rhythmNotes(rootMidi, beats, startBeat) {
  const notes = [];
  let bass = rootMidi - 12;
  while (bass < 28) bass += 12; // keep the bass at E1 or above
  for (let b = 0; b < beats; b++) {
    const barBeat = (startBeat + b) % 4;
    notes.push(
      { at: b, part: 'metronome', note: barBeat === 0 ? 84 : 79, length: 0.1, velocity: 0.8 },
      { at: b, part: 'drums', note: barBeat % 2 ? 38 : 36, length: 0.25, velocity: 0.9 },
      { at: b, part: 'drums', note: 42, length: 0.25, velocity: 0.5 },
      { at: b + 0.5, part: 'drums', note: 42, length: 0.25, velocity: 0.3 }
    );
    // Root on the chord's first beat and every second beat after it.
    if (b % 2 === 0 && Number.isFinite(rootMidi)) {
      notes.push({ at: b, part: 'bass', note: bass, length: Math.min(2, beats - b) * 0.9, velocity: 0.8 });
    }
  }
  return notes;
}

/**
 * 16-bit PCM WAV bytes of an AudioBuffer, scaled so the loudest sample peaks
 * at -1 dBFS.
 */
export function audioBufferToWav(buffer) {
  const channels = Array.from({ length: buffer.numberOfChannels }, (_, c) => buffer.getChannelData(c));
  let peak = 0;
  for (const data of channels) for (const v of data) peak = Math.max(peak, Math.abs(v));
  const gain = peak > 0 ? 0.89 / peak : 1;

  const dataBytes = buffer.length * channels.length * 2;
  const view = new DataView(new ArrayBuffer(44 + dataBytes));
  const text = (offset, s) => [...s].forEach((ch, i) => view.setUint8(offset + i, ch.charCodeAt(0)));
  text(0, 'RIFF');
  view.setUint32(4, 36 + dataBytes, true);
  text(8, 'WAVE');
  text(12, 'fmt ');
  view.setUint32(16, 16, true); // fmt chunk size
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, channels.length, true);
  view.setUint32(24, buffer.sampleRate, true);
  view.setUint32(28, buffer.sampleRate * channels.length * 2, true); // bytes per second
  view.setUint16(32, channels.length * 2, true); // bytes per frame
  view.setUint16(34, 16, true); // bits per sample
  text(36, 'data');
  view.setUint32(40, dataBytes, true);
  let offset = 44;
  for (let i = 0; i < buffer.length; i++) {
    for (const data of channels) {
      view.setInt16(offset, Math.round(Math.max(-1, Math.min(1, data[i] * gain)) * 0x7fff), true);
      offset += 2;
    }
  }
  return view.buffer;
}

function downloadBlob(blob, fileName) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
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
    this.rhythm = { metronome: false, bass: false, drums: false }; // read live while playing
    this.rhythmKit = null;
    // Settles when no WAV render is running. While one sets up, Tone's global
    // context is the offline one, so nothing may build or play nodes until then.
    this.rendering = Promise.resolve();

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

      // Rhythm section: dry, on its own bus, built from Tone's synths (no samples).
      this.rhythmBus = new Tone.Volume(-6).toDestination();
      const hatFilter = new Tone.Filter(7000, 'highpass').connect(this.rhythmBus);
      this.rhythmKit = {
        filter: hatFilter,
        kick: new Tone.MembraneSynth({ volume: -4, envelope: { attack: 0.001, decay: 0.35, sustain: 0 } }).connect(this.rhythmBus),
        snare: new Tone.NoiseSynth({ volume: -12, envelope: { attack: 0.001, decay: 0.18, sustain: 0 } }).connect(this.rhythmBus),
        hat: new Tone.NoiseSynth({ volume: -16, envelope: { attack: 0.001, decay: 0.04, sustain: 0 } }).connect(hatFilter),
        bass: new Tone.MonoSynth({
          volume: -13,
          oscillator: { type: 'triangle' },
          envelope: { attack: 0.01, decay: 0.3, sustain: 0.6, release: 0.3 },
          filterEnvelope: { attack: 0.01, decay: 0.2, sustain: 0.4, baseFrequency: 200, octaves: 2.5 },
        }).connect(this.rhythmBus),
        click: new Tone.Synth({
          volume: -4,
          oscillator: { type: 'sine' },
          envelope: { attack: 0.001, decay: 0.05, sustain: 0, release: 0.02 },
        }).connect(this.rhythmBus),
      };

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
    await this.rendering;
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
    if (this.rhythmBus) {
      this.rhythmBus.volume.value = db;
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
   * Every note of the progression with times in beats (`beat`), shared by
   * playback and MIDI export: the keys in `style` plus the metronome, drums
   * and bass parts (callers keep the parts that are switched on). `marks`
   * gives each chord's start and length.
   */
  scoreProgression(chords, octave = 3, durations = null, style = 'chords') {
    const voicings = this.voiceProgression(chords, octave);
    const notes = [];
    const marks = [];
    let beat = 0;
    chords.forEach((chord, index) => {
      const beats = chordBeats(durations?.[index]);
      marks.push({ beat, beats, index });
      const parts = [...styleNotes(voicings[index], beats, style), ...rhythmNotes(this.chordToMidi(chord, octave)[0], beats, beat)];
      parts.forEach((n) => notes.push({ ...n, beat: beat + n.at }));
      beat += beats;
    });
    return { notes, marks, totalBeats: beat };
  }

  /** Sound one score note at `time`; rhythm parts only while switched on. */
  playNote({ part, note, length, velocity }, time, beatSeconds) {
    const seconds = length * beatSeconds;
    if (part === 'keys') {
      this.synth.triggerAttackRelease(this.midiToFrequency(note), seconds, time, velocity);
      return;
    }
    const kit = this.rhythmKit;
    if (!kit || !this.rhythm[part]) return;
    if (part === 'bass') kit.bass.triggerAttackRelease(this.midiToFrequency(note), seconds, time, velocity);
    else if (part === 'metronome') kit.click.triggerAttackRelease(this.midiToFrequency(note), seconds, time, velocity);
    else if (note === 36) kit.kick.triggerAttackRelease('C1', seconds, time, velocity);
    else (note === 38 ? kit.snare : kit.hat).triggerAttackRelease(seconds, time, velocity);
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
    await this.rendering;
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
  async playProgression(chords, tempo = 120, loop = false, octave = 3, durations = null, style = 'chords') {
    await this.rendering;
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

    const secondsPerBeat = 60 / tempo;
    const { notes, marks, totalBeats } = this.scoreProgression(chords, octave, durations, style);
    const events = [
      ...marks.map((mark) => ({ ...mark, part: 'chord', time: mark.beat * secondsPerBeat })),
      ...notes.map((note) => ({ ...note, time: note.beat * secondsPerBeat })),
    ];

    // Every note is its own Part event, so Stop cancels what hasn't sounded yet.
    // Part converts event times to ticks, so tempo changes mid-playback move the
    // events; note lengths and the end-of-playback timer use the live BPM.
    this.sequence = new Tone.Part(
      (time, event) => {
        const beatSeconds = 60 / Tone.getTransport().bpm.value;
        if (event.part !== 'chord') {
          this.playNote(event, time, beatSeconds);
          return;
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
          const untilEndMs = (time - Tone.immediate() + event.beats * beatSeconds) * 1000 + 500;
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

    // dispose() cancels every pending event. Part.stop() is skipped on purpose:
    // after the transport stops it can compute a tiny negative time and throw.
    if (this.sequence) {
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
   * options: { durations, octave, tempo, style } so the exported file
   * matches what the user set/heard (per-chord beats, octave, BPM, style,
   * and the bass and drums when they are switched on).
   */
  exportToMidi(chords, fileName = 'progression.mid', options = {}) {
    downloadBlob(this.midiDataToBlob(this.createMidiData(chords, options)), fileName);
  }

  /**
   * Render one pass of the progression faster than real time and download it
   * as a WAV file: the current instrument, voicing, style and rhythm parts,
   * plus a few seconds for the last chord and the reverb to ring out.
   * Normalized, so the volume slider doesn't apply. Same options as MIDI.
   */
  async exportToWav(chords, fileName = 'progression.wav', options = {}) {
    const { durations = null, octave = 3, tempo = 120, style = 'chords' } = options;
    await this.rendering;
    const { notes, totalBeats } = this.scoreProgression(chords, octave, durations, style);
    const beatSeconds = 60 / tempo;
    const settings = { audioQuality: this.audioQuality, currentSynthType: this.currentSynthType, rhythm: { ...this.rhythm } };

    const render = Tone.Offline(async () => {
      // A second engine builds the same chain inside the offline context.
      const engine = Object.assign(new AudioEngine(), settings);
      await engine.initialize();
      await engine.reverb.ready;
      notes.sort((a, b) => a.beat - b.beat).forEach((note) => engine.playNote(note, note.beat * beatSeconds, beatSeconds));
    }, totalBeats * beatSeconds + 3);
    this.rendering = render.catch(() => {});
    const rendered = await render;
    downloadBlob(new Blob([audioBufferToWav(rendered.get())], { type: 'audio/wav' }), fileName);
  }

  /**
   * Create MIDI data from chords: one format-0 track with the keys on channel
   * 1, the bass on channel 2 and the drums on channel 10 (the General MIDI drum
   * channel). The metronome is left out.
   */
  createMidiData(chords, options = {}) {
    const { durations = null, octave = 3, tempo = 120, style = 'chords' } = options;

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

    const channels = { keys: 0, bass: 1, drums: 9 };
    const noteEvents = []; // { tick, type: 'on' | 'off', note, channel, velocity }
    for (const n of this.scoreProgression(chords, octave, durations, style).notes) {
      if (n.part !== 'keys' && (n.part === 'metronome' || !this.rhythm[n.part])) continue;
      const channel = channels[n.part];
      const velocity = Math.max(1, Math.min(127, Math.round(n.velocity * 100)));
      noteEvents.push({ tick: Math.round(n.beat * ticksPerBeat), type: 'on', note: n.note, channel, velocity });
      noteEvents.push({ tick: Math.round((n.beat + n.length) * ticksPerBeat), type: 'off', note: n.note, channel, velocity: 0x40 });
    }

    // Order by time; at equal ticks emit note-offs before note-ons.
    noteEvents.sort((a, b) => a.tick - b.tick || (a.type === 'off' ? -1 : 1));

    // Emit track events with delta times.
    const events = [];
    events.push(
      0x00, 0xFF, 0x51, 0x03, // delta, meta, tempo, length
      (microsecondsPerQuarter >> 16) & 0xFF,
      (microsecondsPerQuarter >> 8) & 0xFF,
      microsecondsPerQuarter & 0xFF,
      0x00, 0xC1, 33 // channel 2: Electric Bass (finger)
    );

    let lastTick = 0;
    for (const ev of noteEvents) {
      const delta = Math.max(0, ev.tick - lastTick);
      lastTick = ev.tick;
      const status = (ev.type === 'on' ? 0x90 : 0x80) | ev.channel;
      const note = Math.max(0, Math.min(127, ev.note));
      events.push(...this.encodeVariableLength(delta), status, note, ev.velocity);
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
    if (this.rhythmKit) Object.values(this.rhythmKit).forEach((node) => node.dispose());
    if (this.rhythmBus) this.rhythmBus.dispose();
    this.rhythmKit = null;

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
