import { describe, it, expect, beforeEach, vi } from 'vitest';
import { AudioEngine, styleNotes, rhythmNotes, audioBufferToWav } from './audioEngine';
import mappings from '../../public/model/mappings.json';

describe('AudioEngine', () => {
  let audioEngine;

  beforeEach(() => {
    audioEngine = new AudioEngine();
    vi.clearAllMocks();
  });

  describe('initialization', () => {
    it('should create AudioEngine instance', () => {
      expect(audioEngine).toBeDefined();
      expect(audioEngine.initialized).toBe(false);
      expect(audioEngine.isPlaying).toBe(false);
      expect(audioEngine.currentSynthType).toBe('acoustic-piano');
    });
  });

  describe('chordToMidi', () => {
    it('should convert major chords to MIDI notes', () => {
      const midiNotes = audioEngine.chordToMidi('C', 4);
      expect(midiNotes).toHaveLength(3);
      expect(midiNotes).toEqual([60, 64, 67]); // C4, E4, G4
    });

    it('should convert minor chords to MIDI notes', () => {
      const midiNotes = audioEngine.chordToMidi('Am', 4);
      expect(midiNotes).toHaveLength(3);
      expect(midiNotes).toEqual([69, 72, 76]); // A4, C5, E5
    });

    it('should convert 7th chords correctly', () => {
      const midiNotes = audioEngine.chordToMidi('Cmaj7', 4);
      expect(midiNotes).toHaveLength(4);
      expect(midiNotes).toEqual([60, 64, 67, 71]); // C4, E4, G4, B4
    });

    it('should handle dominant 7th chords', () => {
      const midiNotes = audioEngine.chordToMidi('G7', 4);
      expect(midiNotes).toHaveLength(4);
      expect(midiNotes).toEqual([67, 71, 74, 77]); // G4, B4, D5, F5
    });

    it('should handle suspended chords', () => {
      const sus2 = audioEngine.chordToMidi('Csus2', 4);
      expect(sus2).toEqual([60, 62, 67]); // C4, D4, G4

      const sus4 = audioEngine.chordToMidi('Csus4', 4);
      expect(sus4).toEqual([60, 65, 67]); // C4, F4, G4
    });

    it('should handle diminished chords', () => {
      const dim = audioEngine.chordToMidi('Cdim', 4);
      expect(dim).toEqual([60, 63, 66]); // C4, Eb4, Gb4

      const dim7 = audioEngine.chordToMidi('Cdim7', 4);
      expect(dim7).toHaveLength(4);
    });

    it('should handle augmented chords', () => {
      const aug = audioEngine.chordToMidi('Caug', 4);
      expect(aug).toEqual([60, 64, 68]); // C4, E4, G#4
    });

    it('should handle sharps and flats', () => {
      const cSharp = audioEngine.chordToMidi('C#', 4);
      expect(cSharp[0]).toBe(61); // C#4

      const dFlat = audioEngine.chordToMidi('Db', 4);
      expect(dFlat[0]).toBe(61); // Db4 (same as C#4)
    });

    it('should handle different octaves', () => {
      const c3 = audioEngine.chordToMidi('C', 3);
      const c4 = audioEngine.chordToMidi('C', 4);
      const c5 = audioEngine.chordToMidi('C', 5);

      expect(c4[0] - c3[0]).toBe(12); // 1 octave difference
      expect(c5[0] - c4[0]).toBe(12); // 1 octave difference
    });

    it('should return no notes for an unreadable chord', () => {
      expect(audioEngine.chordToMidi('InvalidChord', 4)).toEqual([]);
    });

    it('should voice every chord in the model vocabulary', () => {
      const vocab = Object.keys(mappings.token_to_int).filter((t) => !t.startsWith('<'));
      expect(vocab).toHaveLength(84);
      for (const chord of vocab) {
        const notes = audioEngine.chordToMidi(chord, 3);
        expect(notes.length, chord).toBeGreaterThanOrEqual(3);
        expect(notes.every((n, i) => i === 0 || n > notes[i - 1]), chord).toBe(true);
      }
    });

    it('should normalize vocabulary sharp tokens for Tonal (e.g. Fs11)', () => {
      const fs11 = audioEngine.chordToMidi('Fs11', 4);
      expect(fs11.length).toBeGreaterThan(3);
    });
  });

  describe('voiceProgression', () => {
    it('moves each chord to the inversion closest to the previous one', () => {
      expect(audioEngine.voiceProgression(['C', 'F', 'G', 'C'], 4)).toEqual([
        [60, 64, 67], // C
        [60, 65, 69], // F/C
        [59, 62, 67], // G/B
        [60, 64, 67], // C
      ]);
    });

    it('keeps every chord tone and plays root position when turned off', () => {
      const chords = ['Am', 'Fmaj7', 'C', 'G7', 'Bbmaj7', 'F#m7'];
      const pitchClasses = (notes) => notes.map((n) => n % 12).sort((a, b) => a - b);
      audioEngine.voiceProgression(chords, 3).forEach((notes, i) => {
        expect(pitchClasses(notes), chords[i]).toEqual(pitchClasses(audioEngine.chordToMidi(chords[i], 3)));
      });
      expect(audioEngine.voiceProgression(chords, 3, false)).toEqual(
        chords.map((c) => audioEngine.chordToMidi(c, 3)),
      );
    });
  });

  describe('playback styles and rhythm section', () => {
    const triad = [60, 64, 67];
    const pitchClasses = (notes) => [...new Set(notes.map((n) => n.note % 12))].sort((a, b) => a - b);

    it('keeps every style inside the chord and on its tones', () => {
      for (const style of ['chords', 'strum', 'arpeggio', 'updown']) {
        const notes = styleNotes(triad, 4, style);
        expect(pitchClasses(notes), style).toEqual([0, 4, 7]);
        expect(notes.every((n) => n.at >= 0 && n.length > 0 && n.at + n.length <= 4 + 1e-9), style).toBe(true);
      }
    });

    it('strums the D-DU-UDU pattern and walks up and down in eighths', () => {
      const strumStarts = [...new Set(styleNotes(triad, 4, 'strum').map((n) => Math.floor(n.at * 2) / 2))];
      expect(strumStarts).toEqual([0, 1, 1.5, 2.5, 3, 3.5]);
      expect(styleNotes(triad, 4, 'updown').map((n) => n.note)).toEqual([60, 64, 67, 72, 67, 64, 60, 64]);
    });

    it('puts kick and snare on the bar and the bass on the chord root', () => {
      const notes = rhythmNotes(60, 2, 2); // a two-beat chord on beats 3 and 4 of the bar
      expect(notes.filter((n) => n.part === 'drums' && n.note !== 42).map((n) => n.note)).toEqual([36, 38]);
      expect(notes.filter((n) => n.part === 'metronome').map((n) => n.note)).toEqual([79, 79]);
      expect(notes.filter((n) => n.part === 'bass')).toEqual([expect.objectContaining({ at: 0, note: 48 })]);
    });

    it('exports bass and drums to MIDI only when they are switched on', () => {
      const statuses = (data) => new Set([...data].filter((byte) => byte >= 0x90 && byte <= 0x9f));
      expect(statuses(audioEngine.createMidiData(['C', 'G']))).toEqual(new Set([0x90]));
      audioEngine.rhythm = { metronome: true, bass: true, drums: true };
      expect(statuses(audioEngine.createMidiData(['C', 'G']))).toEqual(new Set([0x90, 0x91, 0x99]));
    });
  });

  describe('WAV export', () => {
    it('writes 16-bit PCM WAV, interleaved and peaking at -1 dBFS', () => {
      const left = Float32Array.from([0.5, -0.25, 0]);
      const right = Float32Array.from([0, 0.1, -0.5]);
      const buffer = { numberOfChannels: 2, length: 3, sampleRate: 44100, getChannelData: (c) => [left, right][c] };
      const view = new DataView(audioBufferToWav(buffer));
      const text = (at, n) => String.fromCharCode(...new Uint8Array(view.buffer, at, n));

      expect([text(0, 4), text(8, 4), text(12, 4), text(36, 4)]).toEqual(['RIFF', 'WAVE', 'fmt ', 'data']);
      expect(view.byteLength).toBe(44 + 3 * 2 * 2);
      expect([view.getUint16(22, true), view.getUint32(24, true), view.getUint16(34, true)]).toEqual([2, 44100, 16]);
      const samples = Array.from({ length: 6 }, (_, i) => view.getInt16(44 + i * 2, true));
      const top = Math.round(0.89 * 0x7fff);
      expect(samples).toEqual([top, 0, Math.round(-0.445 * 0x7fff), Math.round(0.178 * 0x7fff), 0, -top]);
    });
  });

  describe('midiToFrequency', () => {
    it('should convert MIDI notes to frequencies', () => {
      // Middle C (C4) = MIDI 60 = 261.63 Hz (approximately)
      const freq = audioEngine.midiToFrequency(60);
      expect(freq).toBeDefined();
      expect(typeof freq).toBe('number');
    });
  });

  describe('synth types', () => {
    it('should support multiple synth types', async () => {
      const types = ['acoustic-piano', 'electric-piano', 'pad', 'organ', 'strings', 'synth-lead', 'electric'];

      for (const type of types) {
        await expect(audioEngine.createSynth(type)).resolves.toBeUndefined();
        expect(audioEngine.currentSynthType).toBe(type);
      }
    });

    it('should default to acoustic piano for unknown type', async () => {
      await audioEngine.createSynth('unknown');
      expect(audioEngine.currentSynthType).toBe('acoustic-piano');
    });
  });

  describe('playback state', () => {
    it('should track playback state', () => {
      const state = audioEngine.getState();

      expect(state).toBeDefined();
      expect(state.isPlaying).toBe(false);
      expect(state.isLooping).toBe(false);
      expect(state.currentChordIndex).toBe(-1);
      expect(state.synthType).toBe('acoustic-piano');
      expect(state.initialized).toBe(false);
    });

    it('should toggle loop state', () => {
      expect(audioEngine.isLooping).toBe(false);

      const newState = audioEngine.toggleLoop();
      expect(newState).toBe(true);
      expect(audioEngine.isLooping).toBe(true);

      audioEngine.toggleLoop();
      expect(audioEngine.isLooping).toBe(false);
    });
  });

  describe('MIDI export', () => {
    it('should create MIDI data structure', () => {
      const chords = ['C', 'F', 'G', 'C'];
      const midiData = audioEngine.createMidiData(chords);

      expect(midiData).toBeInstanceOf(Uint8Array);
      expect(midiData.length).toBeGreaterThan(0);

      // Check MIDI header "MThd"
      expect(midiData[0]).toBe(0x4d); // 'M'
      expect(midiData[1]).toBe(0x54); // 'T'
      expect(midiData[2]).toBe(0x68); // 'h'
      expect(midiData[3]).toBe(0x64); // 'd'
    });

    it('should encode variable length values', () => {
      const encoded = audioEngine.encodeVariableLength(127);
      expect(encoded).toEqual([127]);

      const encoded128 = audioEngine.encodeVariableLength(128);
      expect(encoded128).toEqual([0x81, 0x00]);

      const encoded0 = audioEngine.encodeVariableLength(0);
      expect(encoded0).toEqual([0]);
    });

    it('should convert MIDI data to Blob', () => {
      const data = new Uint8Array([1, 2, 3, 4]);
      const blob = audioEngine.midiDataToBlob(data);

      expect(blob).toBeInstanceOf(Blob);
      expect(blob.type).toBe('audio/midi');
    });
  });

  describe('edge cases', () => {
    it('should handle empty chord progression', () => {
      expect(() => audioEngine.createMidiData([])).not.toThrow();
    });

    it('should handle null callbacks', () => {
      expect(() => {
        audioEngine.onChordChange = null;
        audioEngine.onPlaybackEnd = null;
      }).not.toThrow();
    });

    it('should handle rapid start/stop', () => {
      expect(() => {
        audioEngine.stop();
        audioEngine.stop();
        audioEngine.stop();
      }).not.toThrow();
    });
  });

  describe('cleanup', () => {
    it('should dispose resources properly', () => {
      expect(() => audioEngine.dispose()).not.toThrow();
      expect(audioEngine.initialized).toBe(false);
    });
  });
});
