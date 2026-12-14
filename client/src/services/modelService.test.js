import { describe, it, expect, beforeAll, vi, afterEach } from 'vitest';
import modelService from './modelService';

const ROOTS = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];
const QUALITIES = ['', 'm', '7', 'm7', 'maj7', 'dim', 'sus4'];

describe('modelService chord spelling', () => {
  beforeAll(() => {
    // Same shape as public/model/mappings.json: 84 chords plus special tokens.
    const tokens = ['<PAD>', '<START>', ...ROOTS.flatMap((r) => QUALITIES.map((q) => r + q))];
    modelService.mappings = Object.fromEntries(tokens.map((t, i) => [t, i]));
    modelService.chords = tokens.filter((t) => !t.startsWith('<'));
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

describe('modelService music theory', () => {
  it('detects the tonal center, including relative minor', () => {
    expect(modelService.detectKey(['C', 'G', 'Am', 'F'])).toBe('C Major');
    expect(modelService.detectKey(['Am', 'F', 'C', 'G'])).toBe('A Minor');
    expect(modelService.detectKey(['Am', 'Dm', 'E7', 'Am'])).toBe('A Minor');
    expect(modelService.detectKey(['D', 'A', 'Bm', 'G'])).toBe('D Major');
    expect(modelService.detectKey([])).toBe('C Major');
  });

  it('writes Roman numerals in standard notation', () => {
    expect(modelService.chordsToRomanNumerals(['C', 'G', 'Am', 'F'], 'C Major')).toEqual(['I', 'V', 'vi', 'IV']);
    expect(modelService.chordsToRomanNumerals(['Am', 'Dm', 'E7', 'G'], 'A Minor')).toEqual(['i', 'iv', 'V7', 'VII']);
    expect(modelService.chordsToRomanNumerals(['Bdim', 'G7', 'Fmaj7'], 'C Major')).toEqual(['vii°', 'V7', 'IVmaj7']);
  });
});

describe('modelService sampling', () => {
  afterEach(() => vi.restoreAllMocks());

  it('samples only inside the top-p nucleus', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.999);
    expect(modelService.sampleWithTopP([0.7, 0.2, 0.1], 0.5, 1)).toBe(0);
    expect(modelService.sampleWithTopP([0.7, 0.2, 0.1], 1, 1)).toBe(2);
  });

  it('becomes greedy as temperature approaches zero', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.999);
    expect(modelService.sampleWithTopP([0.1, 0.5, 0.4], 1, 0.01)).toBe(1);
  });

  it('starts low-adventure runs on a plain triad', () => {
    for (let i = 0; i < 50; i++) {
      expect(modelService.getRandomStartChord(10)).toMatch(/^[A-G][#b]?m?$/);
    }
  });
});
