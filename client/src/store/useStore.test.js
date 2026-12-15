import { describe, it, expect, beforeAll, beforeEach, vi } from 'vitest';
import useStore from './useStore';
import modelService from '../services/modelService';

const initial = useStore.getState();
const progression = () => useStore.getState().currentProgression;

describe('useStore progression editing', () => {
  beforeAll(() => {
    modelService.chords = ['C', 'Dm', 'Em', 'F', 'G', 'Am', 'B', 'G7'];
  });

  beforeEach(() => {
    useStore.setState(initial, true);
    useStore.getState().loadProgression({ chords: ['C', 'F', 'G', 'Am'], durations: [2, 4, 4, 8] });
  });

  it('loads a progression with aligned ids, default octave and detected key', () => {
    const p = progression();
    expect(p.chordItemIds).toHaveLength(4);
    expect(new Set(p.chordItemIds).size).toBe(4);
    expect(p.metadata.octave).toBe(3);
    expect(useStore.getState().detectedKey).toBe('C Major');
  });

  it('keeps chords, durations and ids aligned through add, move and remove', () => {
    const { addChord, moveChord, removeChord } = useStore.getState();
    addChord(1, 'Dm');
    const added = progression().chordItemIds[1];
    moveChord(1, 3);
    removeChord(0);

    const p = progression();
    expect(p.chords).toEqual(['F', 'G', 'Dm', 'Am']);
    expect(p.durations).toEqual([4, 4, 4, 8]);
    expect(p.chordItemIds[2]).toBe(added);
  });

  it('refuses chords outside the vocabulary and the last remaining chord', () => {
    const { replaceChord, removeChord, loadProgression } = useStore.getState();
    replaceChord(0, 'C13');
    expect(progression().chords[0]).toBe('C');

    loadProgression({ chords: ['C'] });
    removeChord(0);
    expect(progression().chords).toEqual(['C']);
  });

  it('carries the octave when a transposition wraps past C', () => {
    const { loadProgression, transposeProgression } = useStore.getState();
    loadProgression({ chords: ['B', 'G'], metadata: { octave: 3 } });
    transposeProgression(1);
    expect(progression().chords).toEqual(['C', 'Ab']);
    expect(progression().metadata.octave).toBe(4);

    transposeProgression(-1);
    expect(progression().chords).toEqual(['B', 'G']);
    expect(progression().metadata.octave).toBe(3);
  });

  it('undoes and redoes edits, and a new edit clears redo', () => {
    const { replaceChord, transposeProgression, undo, redo } = useStore.getState();
    replaceChord(0, 'Dm');
    transposeProgression(2);
    expect(progression().chords).toEqual(['Em', 'G', 'A', 'Bm']);

    undo();
    expect(progression().chords).toEqual(['Dm', 'F', 'G', 'Am']);
    undo();
    expect(progression().chords).toEqual(['C', 'F', 'G', 'Am']);
    expect(useStore.getState().detectedKey).toBe('C Major');

    redo();
    expect(progression().chords).toEqual(['Dm', 'F', 'G', 'Am']);
    replaceChord(1, 'G');
    expect(useStore.getState().future).toEqual([]);
  });

  it('continues the progression with the model, as one undo step', async () => {
    const next = ['G', 'Am', 'F'];
    const predict = vi
      .spyOn(modelService, 'predictNextChord')
      .mockImplementation(async () => ({ chord: next.shift(), candidates: [] }));

    await useStore.getState().continueProgression(3);
    expect(progression().chords).toEqual(['C', 'F', 'G', 'Am', 'G', 'Am', 'F']);
    expect(progression().durations).toEqual([2, 4, 4, 8, 4, 4, 4]);
    expect(progression().chordItemIds).toHaveLength(7);
    expect(predict).toHaveBeenLastCalledWith(['C', 'F', 'G', 'Am', 'G', 'Am'], 'pop', 50, 'any');
    expect(useStore.getState().isGenerating).toBe(false);
    expect(useStore.getState().detectedKey).toBe('C Major');

    useStore.getState().undo();
    expect(progression().chords).toEqual(['C', 'F', 'G', 'Am']);
    predict.mockRestore();
  });

  it('persists only the progression and form inputs', () => {
    const { partialize } = useStore.persist.getOptions();
    expect(Object.keys(partialize(useStore.getState())).sort()).toEqual(
      ['adventure', 'count', 'currentProgression', 'detectedKey', 'genre', 'octave', 'section'],
    );
  });
});
