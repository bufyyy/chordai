import { describe, it, expect, beforeAll } from 'vitest';
import modelService from './modelService';

const ROOTS = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];
const QUALITIES = ['', 'm', '7', 'm7', 'maj7', 'dim', 'sus4'];

describe('modelService chord spelling', () => {
  beforeAll(() => {
    // Same shape as public/model/mappings.json: 84 chords plus special tokens.
    const tokens = ['<PAD>', '<START>', ...ROOTS.flatMap((r) => QUALITIES.map((q) => r + q))];
    modelService.mappings = Object.fromEntries(tokens.map((t, i) => [t, i]));
  });

  it('transposes every vocabulary chord by every interval into the vocabulary', () => {
    for (const root of ROOTS) {
      for (const quality of QUALITIES) {
        for (let semitones = -11; semitones <= 11; semitones++) {
          const out = modelService.transposeChord(root + quality, semitones);
          expect(modelService.toVocabToken(out), `${root}${quality} ${semitones}`).toBe(out);
        }
      }
    }
  });

  it('transposes A D E F#m down a semitone to Ab C# Eb Fm', () => {
    expect(modelService.transposeProgression(['A', 'D', 'E', 'F#m'], -1)).toEqual(['Ab', 'C#', 'Eb', 'Fm']);
  });

  it('accepts any spelling of a known chord and rejects unknown ones', () => {
    expect(modelService.toVocabToken('Db')).toBe('C#');
    expect(modelService.toVocabToken('g#m')).toBe('Abm');
    expect(modelService.toVocabToken(' a#7 ')).toBe('Bb7');
    expect(modelService.toVocabToken('F♯m7')).toBe('F#m7');
    expect(modelService.toVocabToken('C9')).toBeNull();
    expect(modelService.toVocabToken('Xyz')).toBeNull();
    expect(modelService.toVocabToken(5)).toBeNull();
    expect(modelService.toVocabToken('<PAD>')).toBeNull();
  });
});
