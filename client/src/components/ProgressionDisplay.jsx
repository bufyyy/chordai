import { useState, useEffect, useMemo, useCallback } from 'react';
import useStore from '../store/useStore';
import { saveToHistory, saveToFavorites, isInFavorites, removeFromFavorites } from '../utils/storage';
import { getSettings } from '../utils/storage';
import { exportAsPdf, copyShareUrl } from '../utils/exportUtils';
import modelService from '../services/modelService';
import ChordPicker from './ChordPicker';
import { sectionStyle, sectionNameByIndex } from '../constants/songStructure';

const EMPTY_CHORDS = [];

// Tiles cycle through the palette unless a song section dictates the colour.
const TILE_COLORS = ['bg-sun', 'bg-powder', 'bg-blush', 'bg-mint'];

/**
 * "Model's brain" panel: shows the top candidates the model weighed for this
 * slot, with the actually-sampled chord highlighted. Bars are scaled relative
 * to the strongest candidate for visual punch; the % text is the real value.
 * Colours use currentColor so it reads on both pastel and playing (ink) tiles.
 */
const ChordInsights = ({ candidates, chosen }) => {
  if (!candidates?.length) return null;
  const sorted = [...candidates].sort((a, b) => b.prob - a.prob).slice(0, 5);
  const max = Math.max(...sorted.map((c) => c.prob), 1e-6);

  return (
    <div
      className="mt-4 pt-3 border-t-2 border-dashed border-current text-left"
      onClick={(e) => e.stopPropagation()}
      data-testid="chord-insights"
    >
      <div className="text-xs font-semibold mb-2">Model considered</div>
      <div className="space-y-1.5">
        {sorted.map(({ token, prob }) => {
          const isChosen = token === chosen;
          return (
            <div key={token} className="flex items-center gap-2">
              <span className={`w-12 shrink-0 text-xs font-semibold truncate ${isChosen ? '' : 'opacity-70'}`}>
                {modelService.formatChordWithSymbols(token)}
              </span>
              <div className="flex-1 h-2 rounded-full bg-white/60 overflow-hidden">
                <div
                  className={`h-full rounded-full bg-current transition-all duration-500 ${isChosen ? '' : 'opacity-40'}`}
                  style={{ width: `${Math.max(6, (prob / max) * 100)}%` }}
                />
              </div>
              <span
                className={`w-9 shrink-0 text-right text-[11px] tabular-nums ${isChosen ? 'font-semibold' : 'opacity-70'}`}
              >
                {Math.round(prob * 100)}%
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
};

const ChordCard = ({
  chord,
  index,
  octave,
  isPlaying,
  onCardClick,
  romanNumeral,
  beats = 4,
  onDecreaseBeats,
  onIncreaseBeats,
  disableDurationControls = false,
  candidates = null,
  showInsights = false,
  sectionName = null,
}) => {
  const section = sectionName ? sectionStyle(sectionName) : null;
  const tile = section?.tile ?? TILE_COLORS[index % TILE_COLORS.length];
  const tilt = index % 2 ? 'rotate-1' : '-rotate-1';
  const beatButton =
    'w-7 h-7 rounded-full border-2 border-current font-bold leading-none disabled:opacity-30 disabled:cursor-not-allowed';

  return (
    <div
      role={onCardClick ? 'button' : undefined}
      tabIndex={onCardClick ? 0 : undefined}
      onClick={onCardClick}
      onKeyDown={
        onCardClick
          ? (e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onCardClick();
              }
            }
          : undefined
      }
      className={`h-full rounded-2xl border-2 border-ink p-4 shadow-hard animate-pop transition-transform duration-200 ${
        onCardClick ? 'cursor-pointer' : ''
      } ${isPlaying ? 'bg-ink text-white -translate-y-1' : `${tile} ${tilt} hover:rotate-0`}`}
    >
      <div className="flex items-center gap-2 mb-3 pr-4" data-testid={`chord-card-label-${index}`}>
        {section && (
          <span className="px-2 rounded-full border-2 border-current text-[11px] font-semibold">
            {section.label}
          </span>
        )}
        <span className="text-xs font-semibold opacity-70">Chord {index + 1}</span>
      </div>

      <div className="font-display text-3xl leading-none wrap-break-word">
        {modelService.formatChordWithSymbols(chord)}
        <span className="ml-0.5 align-sub font-sans text-sm font-semibold opacity-60">{octave}</span>
      </div>

      {romanNumeral ? <div className="mt-2 text-sm font-semibold">{romanNumeral}</div> : null}

      <div className="mt-4 flex items-center justify-between gap-1">
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onDecreaseBeats?.();
          }}
          disabled={disableDurationControls || beats <= 1}
          data-testid={`duration-minus-${index}`}
          title="Decrease beats"
          aria-label="Decrease beats"
          className={beatButton}
        >
          −
        </button>
        <span className="text-xs font-semibold tabular-nums" data-testid={`duration-value-${index}`}>
          {beats} beat{beats === 1 ? '' : 's'}
        </span>
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onIncreaseBeats?.();
          }}
          disabled={disableDurationControls || beats >= 8}
          data-testid={`duration-plus-${index}`}
          title="Increase beats"
          aria-label="Increase beats"
          className={beatButton}
        >
          +
        </button>
      </div>

      {showInsights &&
        (candidates?.length ? (
          <ChordInsights candidates={candidates} chosen={chord} />
        ) : (
          <div className="mt-4 pt-3 border-t-2 border-dashed border-current text-xs text-left">
            Seed chord, not predicted by the model.
          </div>
        ))}
    </div>
  );
};

const ProgressionDisplay = () => {
  const {
    model,
    currentProgression,
    detectedKey,
    currentChordIndex,
    isGenerating,
    isPlaying,
    addChord,
    removeChord,
    setChordDuration,
    replaceChord,
    transposeProgression,
    continueProgression,
    past,
    future,
    undo,
    redo,
    addToast,
  } = useStore();

  const [isFavorite, setIsFavorite] = useState(false);
  const [progressionId, setProgressionId] = useState(null);
  const [pickerState, setPickerState] = useState(null);
  const [showRomanNumerals, setShowRomanNumerals] = useState(false);
  const [showInsights, setShowInsights] = useState(false);

  const chords = currentProgression?.chords ?? EMPTY_CHORDS;
  const predictions = currentProgression?.predictions;
  // Insights only exist for a fresh AI generation; structural edits clear them.
  const hasInsights = Array.isArray(predictions) && predictions.some(Boolean);

  // Song-structure metadata (present only for full-song generations).
  const songSections = currentProgression?.sections;
  const sectionForIndex = useMemo(
    () => sectionNameByIndex(songSections, chords.length),
    [songSections, chords.length]
  );
  const hasSongStructure = Array.isArray(songSections) && songSections.length > 0;
  const durations = useMemo(
    () => (currentProgression?.durations?.length ? currentProgression.durations : chords.map(() => 4)),
    [chords, currentProgression?.durations]
  );
  const metadata = currentProgression?.metadata || {};
  const { genre, octave, mood } = metadata;

  const resolvedRomanNumerals = useMemo(() => {
    if (!chords.length || !detectedKey) return null;
    const preset = currentProgression?.romanNumerals;
    if (preset && preset.length === chords.length) return preset;
    return modelService.chordsToRomanNumerals(chords, detectedKey);
  }, [chords, currentProgression?.romanNumerals, detectedKey]);

  // Check if current progression is favorited
  useEffect(() => {
    if (chords.length > 0 && progressionId) {
      setIsFavorite(isInFavorites(progressionId));
    }
  }, [chords, progressionId]);

  // Auto-save to history when progression changes
  useEffect(() => {
    const { autoSaveHistory } = getSettings();
    if (!autoSaveHistory) return;

    // Avoid saving incomplete entries while the key hasn't been detected yet.
    if (chords.length > 0 && detectedKey) {
      const scaleType = detectedKey.toLowerCase().includes('minor') ? 'minor' : 'major';
      const entry = saveToHistory({
        chords: chords,
        durations,
        genre,
        mood,
        key: detectedKey,
        scaleType,
        octave,
        section: metadata.section,
      });
      if (entry) {
        setProgressionId(entry.id);
      }
    }
  }, [chords, durations, genre, detectedKey, mood, octave, metadata.section]);

  const handleCopyProgression = () => {
    const text = chords.map((c) => modelService.formatChordForDisplay(c)).join(' - ');
    navigator.clipboard.writeText(text);
    addToast({ type: 'success', message: 'Copied to clipboard' });
  };

  const handleShare = async () => {
    try {
      await copyShareUrl({ chords, durations, metadata });
      addToast({ type: 'success', message: 'Share link copied to clipboard' });
    } catch {
      addToast({ type: 'error', message: 'Could not copy the share link' });
    }
  };

  const handleExportPdf = async () => {
    try {
      await exportAsPdf({
        chords: chords.map((c) => modelService.formatChordForDisplay(c)),
        metadata: { genre, key: detectedKey },
        romanNumerals: resolvedRomanNumerals,
      });
      addToast({ type: 'success', message: 'PDF exported' });
    } catch {
      addToast({ type: 'error', message: 'Could not export the PDF' });
    }
  };

  const handleChordReplace = useCallback((index, newChord) => {
    replaceChord(index, newChord);
    addToast({ type: 'success', message: 'Chord updated' });
  }, [replaceChord, addToast]);

  const handleChordAdd = useCallback((index, newChord) => {
    addChord(index, newChord);
    addToast({ type: 'success', message: 'Chord added' });
  }, [addChord, addToast]);

  const handleChordRemove = useCallback((index) => {
    if (chords.length <= 1) return;
    removeChord(index);
    addToast({ type: 'success', message: 'Chord removed' });
  }, [chords.length, removeChord, addToast]);

  const handleDurationChange = useCallback(
    (index, delta) => {
      const currentBeats = durations[index] ?? 4;
      const nextBeats = Math.max(1, Math.min(8, currentBeats + delta));
      if (nextBeats === currentBeats) return;
      setChordDuration(index, nextBeats);
    },
    [durations, setChordDuration]
  );

  const handleCardClick = useCallback((index) => {
    if (isGenerating || isPlaying) return;
    setPickerState({ mode: 'replace', index });
  }, [isGenerating, isPlaying]);

  const handleAddClick = useCallback((index) => {
    if (isGenerating || isPlaying) return;
    setPickerState({ mode: 'add', index });
  }, [isGenerating, isPlaying]);

  const handlePickerCancel = useCallback(() => {
    setPickerState(null);
  }, []);

  const handlePickerSelect = useCallback((raw) => {
    if (!pickerState) return;

    if (pickerState.mode === 'add') {
      handleChordAdd(pickerState.index, raw);
    } else {
      handleChordReplace(pickerState.index, raw);
    }
    setPickerState(null);
  }, [pickerState, handleChordAdd, handleChordReplace]);

  const handleContinue = async (count) => {
    try {
      await continueProgression(count);
    } catch {
      addToast({ type: 'error', message: 'Could not continue the progression. Please try again.' });
    }
  };

  const handleTranspose = (semitones) => {
    transposeProgression(semitones);
    addToast({
      type: 'success',
      message: `Transposed ${semitones > 0 ? '+' : ''}${semitones} semitone${Math.abs(semitones) === 1 ? '' : 's'}`,
    });
  };

  const handleToggleFavorite = () => {
    if (!progressionId) return;

    if (isFavorite) {
      if (removeFromFavorites(progressionId)) {
        setIsFavorite(false);
        addToast({ type: 'success', message: 'Removed from favorites' });
      }
    } else {
      const result = saveToFavorites({
        id: progressionId,
        chords: chords,
        durations,
        metadata: {
          genre,
          mood,
          key: detectedKey,
          scaleType: detectedKey?.toLowerCase().includes('minor') ? 'minor' : 'major',
          octave,
          section: metadata.section,
        },
      });
      if (result) {
        setIsFavorite(true);
        addToast({ type: 'success', message: 'Added to favorites' });
      }
    }
  };

  const notation =
    showRomanNumerals && resolvedRomanNumerals?.length
      ? resolvedRomanNumerals
      : chords.map((c) => modelService.formatChordForDisplay(c));

  if (chords.length === 0) {
    return (
      <div className="panel">
        <div className="grid grid-cols-4 gap-3 mb-6" aria-hidden="true">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="h-24 rounded-2xl border-2 border-dashed border-ink/25" />
          ))}
        </div>
        <h3 className="font-display text-2xl mb-1">No progression yet</h3>
        <p className="text-ink/70">
          Select your preferences and click &quot;Generate progression&quot; to get started.
        </p>
      </div>
    );
  }

  return (
    <div className="panel relative z-20 overflow-visible">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
        <h2 className="font-display text-2xl">Your progression</h2>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={undo}
            disabled={!past.length || isGenerating}
            className="btn px-3"
            title="Undo (Ctrl+Z)"
            aria-label="Undo"
          >
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 15L3 9m0 0l6-6M3 9h12a6 6 0 010 12h-3" />
            </svg>
          </button>

          <button
            onClick={redo}
            disabled={!future.length || isGenerating}
            className="btn px-3"
            title="Redo (Ctrl+Shift+Z)"
            aria-label="Redo"
          >
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 15l6-6m0 0l-6-6m6 6H9a6 6 0 000 12h3" />
            </svg>
          </button>

          <button
            onClick={handleToggleFavorite}
            aria-pressed={isFavorite}
            className={`btn px-3 ${isFavorite ? 'bg-sun' : ''}`}
            title={isFavorite ? 'Remove from favorites' : 'Add to favorites'}
            aria-label={isFavorite ? 'Remove from favorites' : 'Add to favorites'}
          >
            <svg
              className="w-5 h-5"
              fill={isFavorite ? 'currentColor' : 'none'}
              stroke="currentColor"
              viewBox="0 0 24 24"
              aria-hidden="true"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M11.049 2.927c.3-.921 1.603-.921 1.902 0l1.519 4.674a1 1 0 00.95.69h4.915c.969 0 1.371 1.24.588 1.81l-3.976 2.888a1 1 0 00-.363 1.118l1.518 4.674c.3.922-.755 1.688-1.538 1.118l-3.976-2.888a1 1 0 00-1.176 0l-3.976 2.888c-.783.57-1.838-.197-1.538-1.118l1.518-4.674a1 1 0 00-.363-1.118l-3.976-2.888c-.784-.57-.38-1.81.588-1.81h4.914a1 1 0 00.951-.69l1.519-4.674z"
              />
            </svg>
          </button>

          <button
            onClick={handleCopyProgression}
            className="btn px-3"
            title="Copy to clipboard"
            aria-label="Copy to clipboard"
          >
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z"
              />
            </svg>
          </button>

          <button onClick={handleShare} className="btn px-3" title="Copy share link" aria-label="Copy share link">
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M13.828 10.172a4 4 0 00-5.656 0l-4 4a4 4 0 105.656 5.656l1.102-1.101m-.758-4.899a4 4 0 005.656 0l4-4a4 4 0 00-5.656-5.656l-1.1 1.1"
              />
            </svg>
          </button>

          <button onClick={handleExportPdf} className="btn px-3" title="Export as PDF" aria-label="Export as PDF">
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 16v-8m0 8l-3-3m3 3l3-3M4 20h16" />
            </svg>
          </button>

          <button
            type="button"
            onClick={() => setShowRomanNumerals((v) => !v)}
            aria-pressed={showRomanNumerals}
            className={`btn text-sm whitespace-nowrap ${showRomanNumerals ? 'is-on' : ''}`}
            title={
              showRomanNumerals
                ? 'Show chord symbol names on cards'
                : 'Show roman numerals (relative to detected key)'
            }
          >
            {showRomanNumerals ? 'Letters' : 'Roman #'}
          </button>

          {hasInsights && (
            <button
              type="button"
              onClick={() => setShowInsights((v) => !v)}
              aria-pressed={showInsights}
              data-testid="toggle-insights"
              className={`btn text-sm whitespace-nowrap ${showInsights ? 'is-on' : ''}`}
              title={
                showInsights
                  ? 'Hide the model\'s candidate probabilities'
                  : 'Show what the AI considered for each chord'
              }
            >
              {showInsights ? 'Hide insights' : 'Model insights'}
            </button>
          )}
        </div>
      </div>

      {hasSongStructure && (
        <div className="mb-4 flex flex-wrap items-center gap-2" data-testid="song-form">
          <span className="text-sm font-semibold mr-1">Song form</span>
          {songSections.map((s, i) => {
            const style = sectionStyle(s.name);
            return (
              <span
                key={`${s.name}-${i}`}
                className={`px-2.5 py-0.5 rounded-full text-xs font-semibold border-2 ${style.pill}`}
              >
                {style.label}
              </span>
            );
          })}
        </div>
      )}

      <p className="text-sm text-ink/70 mb-5">
        {isGenerating
          ? 'Generating… chord editing is paused.'
          : 'Click a chord to replace it, + to insert one after it, × to remove it.'}
      </p>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-5 mb-2 overflow-visible">
        {chords.map((chord, index) => (
          <div
            key={currentProgression?.chordItemIds?.[index] || `${chord}-${index}`}
            data-testid={`chord-card-${index}`}
            className="relative min-h-[140px] overflow-visible"
          >
            <ChordCard
              chord={chord}
              index={index}
              octave={octave}
              isPlaying={index === currentChordIndex}
              onCardClick={!isGenerating && !isPlaying ? () => handleCardClick(index) : undefined}
              beats={durations[index] ?? 4}
              onDecreaseBeats={() => handleDurationChange(index, -1)}
              onIncreaseBeats={() => handleDurationChange(index, 1)}
              disableDurationControls={isGenerating || isPlaying}
              romanNumeral={
                showRomanNumerals && resolvedRomanNumerals?.[index]
                  ? resolvedRomanNumerals[index]
                  : null
              }
              candidates={predictions?.[index] ?? null}
              showInsights={showInsights}
              sectionName={sectionForIndex[index]}
            />
            {chords.length > 1 && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  handleChordRemove(index);
                }}
                disabled={isGenerating || isPlaying}
                title="Remove chord"
                aria-label="Remove chord"
                data-testid={`remove-chord-${index}`}
                className="absolute -top-2 -right-2 z-30 w-7 h-7 rounded-full bg-white border-2 border-ink text-sm font-bold leading-none hover:bg-cherry hover:text-white disabled:opacity-40 disabled:cursor-not-allowed"
              >
                ×
              </button>
            )}

            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                handleAddClick(index + 1);
              }}
              disabled={isGenerating || isPlaying}
              title={`Add chord after ${index + 1}`}
              aria-label={`Add chord after ${index + 1}`}
              data-testid={`add-chord-after-${index}`}
              className="absolute -bottom-3 left-1/2 -translate-x-1/2 z-20 w-8 h-8 rounded-full bg-white border-2 border-ink font-bold leading-none shadow-hard-sm hover:bg-sun disabled:opacity-40 disabled:cursor-not-allowed"
            >
              +
            </button>

            {pickerState?.mode === 'replace' && pickerState.index === index && (
              <ChordPicker mode="replace" onSelect={handlePickerSelect} onCancel={handlePickerCancel} />
            )}
            {pickerState?.mode === 'add' && pickerState.index === index + 1 && (
              <ChordPicker mode="add" onSelect={handlePickerSelect} onCancel={handlePickerCancel} />
            )}
          </div>
        ))}
        <button
          type="button"
          onClick={() => handleAddClick(chords.length)}
          disabled={isGenerating || isPlaying}
          title="Add chord at end"
          data-testid="add-chord-end"
          className="min-h-[140px] rounded-2xl border-2 border-dashed border-ink/40 flex flex-col items-center justify-center gap-1 font-semibold transition-colors hover:border-ink hover:bg-blush-soft disabled:opacity-40 disabled:cursor-not-allowed"
        >
          <span className="font-display text-3xl leading-none">+</span>
          <span className="text-sm">Add chord</span>
        </button>
      </div>

      {model && (
        <div className="mt-8 flex flex-wrap items-center gap-2">
          <span className="text-sm font-semibold mr-1">Continue with AI</span>
          {[2, 4, 8].map((count) => (
            <button
              key={count}
              type="button"
              onClick={() => handleContinue(count)}
              disabled={isGenerating || isPlaying || chords.length >= 32}
              data-testid={`continue-${count}`}
              title={`Let the model add ${count} more chords`}
              className="btn px-3 py-1 text-sm"
            >
              +{count}
            </button>
          ))}
        </div>
      )}

      <div className="mt-8 flex flex-wrap items-end gap-x-8 gap-y-4">
        <div>
          <div className="text-sm text-ink/70">Key</div>
          <div className="font-display text-2xl">{detectedKey || 'Analyzing…'}</div>
        </div>
        <div>
          <div className="text-sm text-ink/70">Genre</div>
          <div className="font-semibold text-lg capitalize">{genre}</div>
        </div>
        <div>
          <div className="text-sm text-ink/70">Length</div>
          <div className="font-semibold text-lg">{chords.length} chords</div>
        </div>
        <div className="sm:ml-auto flex items-center gap-2">
          <button
            type="button"
            onClick={() => handleTranspose(-1)}
            className="btn w-10 h-10 p-0 text-lg"
            title="Transpose down one semitone"
            aria-label="Transpose down one semitone"
          >
            −
          </button>
          <span className="text-sm font-semibold">Transpose</span>
          <button
            type="button"
            onClick={() => handleTranspose(1)}
            className="btn w-10 h-10 p-0 text-lg"
            title="Transpose up one semitone"
            aria-label="Transpose up one semitone"
          >
            +
          </button>
        </div>
      </div>

      <div className="mt-6 rounded-2xl bg-blush-soft px-5 py-4">
        <div className="text-sm text-ink/80 mb-1">Notation</div>
        <div data-testid="notation" className="font-semibold text-lg wrap-break-word">| {notation.join(' | ')} |</div>
      </div>
    </div>
  );
};

export default ProgressionDisplay;
