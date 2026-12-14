import { useState, useMemo } from 'react';
import { famousProgressions, getProgressionsByGenre } from '../data/famousProgressions';
import useStore from '../store/useStore';
import useModal from '../hooks/useModal';

/**
 * Progression Library component
 * Displays famous chord progressions for inspiration
 */
function ProgressionLibrary({ isOpen, onClose }) {
  const { addToast, loadProgression, setGenre, setMood, setKey, setScaleType } = useStore();
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedGenre, setSelectedGenre] = useState('all');
  const dialogRef = useModal(isOpen);

  const filteredProgressions = useMemo(() => {
    let results = famousProgressions;

    if (selectedGenre !== 'all') {
      results = getProgressionsByGenre(selectedGenre);
    }

    if (searchQuery.trim()) {
      const query = searchQuery.toLowerCase();
      results = results.filter((prog) => {
        const nameMatch = prog.name.toLowerCase().includes(query);
        const songMatch = prog.songs?.some((song) => song.toLowerCase().includes(query));
        const chordMatch = prog.chords?.some((chord) => chord.toLowerCase().includes(query));
        return nameMatch || songMatch || chordMatch;
      });
    }

    return results;
  }, [searchQuery, selectedGenre]);

  const handleLoadProgression = (progression) => {
    loadProgression({
      id: Date.now(),
      chords: progression.chords,
      romanNumerals: progression.romanNumerals,
      metadata: {
        genre: progression.genre,
        mood: progression.mood,
        key: progression.key,
        scaleType: progression.scaleType,
        source: 'library',
        originalName: progression.name,
        timestamp: new Date().toISOString(),
      },
    });

    // Update form inputs
    setGenre(progression.genre);
    setMood(progression.mood);
    setKey(progression.key);
    setScaleType(progression.scaleType);

    addToast({
      type: 'success',
      message: `Loaded: ${progression.name}`,
    });

    onClose();
  };

  const genres = ['all', 'pop', 'rock', 'jazz', 'blues', 'rnb', 'edm', 'classical', 'progressive'];

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-[150] flex items-center justify-center p-4 bg-ink/50 animate-fade-in">
      <div
        ref={dialogRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label="Progression Library"
        className="outline-none bg-white rounded-[28px] border-2 border-ink shadow-hard max-w-5xl w-full max-h-[90vh] overflow-hidden flex flex-col animate-scale-in"
      >
        <div className="p-6 pb-4">
          <div className="flex items-start justify-between gap-4 mb-5">
            <div>
              <h2 className="font-display text-3xl">Progression Library</h2>
              <p className="text-ink/70 mt-1">Progressions behind well-known songs. Load one to play or edit it.</p>
            </div>
            <button onClick={onClose} className="btn w-10 h-10 p-0 shrink-0" aria-label="Close">
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>

          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by song, artist or chord"
            aria-label="Search progressions"
            className="field"
          />

          <div className="flex gap-2 mt-4 overflow-x-auto pb-1">
            {genres.map((genre) => (
              <button
                key={genre}
                onClick={() => setSelectedGenre(genre)}
                aria-pressed={selectedGenre === genre}
                className={`btn px-3 py-1 text-sm whitespace-nowrap capitalize ${selectedGenre === genre ? 'is-on' : ''}`}
              >
                {genre}
              </button>
            ))}
          </div>
        </div>

        <div className="flex-1 overflow-y-auto px-6 pb-6">
          {filteredProgressions.length === 0 ? (
            <div className="py-12">
              <h3 className="font-display text-xl mb-1">Nothing matches</h3>
              <p className="text-ink/70">Try a different search or pick another genre.</p>
            </div>
          ) : (
            <div className="grid md:grid-cols-2 gap-4">
              {filteredProgressions.map((progression) => (
                <ProgressionCard key={progression.id} progression={progression} onLoad={handleLoadProgression} />
              ))}
            </div>
          )}
        </div>

        <div className="px-6 py-3 border-t-2 border-ink/10 text-sm text-ink/70">
          Showing {filteredProgressions.length} of {famousProgressions.length} progressions
        </div>
      </div>
    </div>
  );
}

function ProgressionCard({ progression, onLoad }) {
  return (
    <div className="rounded-2xl border-2 border-ink/15 p-4 hover:border-ink transition-colors">
      <div className="flex items-start justify-between gap-3 mb-3">
        <div>
          <h3 className="font-display text-lg leading-tight">{progression.name}</h3>
          <div className="flex flex-wrap items-center gap-2 mt-2 text-xs font-semibold">
            <span className="px-2 py-0.5 rounded-full bg-powder capitalize">{progression.genre}</span>
            <span className="px-2 py-0.5 rounded-full bg-mint capitalize">{progression.mood}</span>
            <span className="text-ink/70 font-normal">
              {progression.key} {progression.scaleType}
            </span>
          </div>
        </div>
        <button
          onClick={() => onLoad(progression)}
          className="btn px-3 py-1 text-sm bg-sun shrink-0"
          aria-label="Load progression"
        >
          Load
        </button>
      </div>

      <div className="flex flex-wrap gap-1.5 mb-3">
        {progression.chords.map((chord, idx) => (
          <span key={idx} className="px-2.5 py-0.5 rounded-lg bg-blush-soft text-sm font-semibold">
            {chord}
          </span>
        ))}
      </div>

      {progression.songs && progression.songs.length > 0 && (
        <p className="text-xs text-ink/70">
          Heard in {progression.songs.slice(0, 2).join(', ')}
          {progression.songs.length > 2 && ` and ${progression.songs.length - 2} more`}
        </p>
      )}
    </div>
  );
}

export default ProgressionLibrary;
