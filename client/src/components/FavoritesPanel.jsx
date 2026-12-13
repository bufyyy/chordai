import { useState, useEffect } from 'react';
import useStore from '../store/useStore';
import {
  getFavorites,
  removeFromFavorites,
  clearFavorites,
  STORAGE_KEYS,
} from '../utils/storage';

const FavoritesPanel = ({ isOpen }) => {
  const [favorites, setFavorites] = useState([]);
  const [editingId, setEditingId] = useState(null);
  const [editingName, setEditingName] = useState('');
  const { currentProgression, loadProgression, setGenre, setMood, setKey, setScaleType } =
    useStore();

  useEffect(() => {
    if (!isOpen) return;
    loadFavorites();
  }, [isOpen, currentProgression]);

  const loadFavorites = () => {
    const data = getFavorites();
    setFavorites(data);
  };

  const handleLoadProgression = (item) => {
    loadProgression({
      chords: item.chords,
      durations: item.durations,
      metadata: item.metadata || {},
    });
    if (item.metadata) {
      if (item.metadata.genre) setGenre(item.metadata.genre);
      if (item.metadata.mood) setMood(item.metadata.mood);
      if (item.metadata.key) setKey(item.metadata.key);
      if (item.metadata.scaleType) setScaleType(item.metadata.scaleType);
    }
  };

  const handleRemoveItem = (id) => {
    if (removeFromFavorites(id)) {
      loadFavorites();
    }
  };

  const handleClearAll = () => {
    if (window.confirm('Are you sure you want to clear all favorites?')) {
      if (clearFavorites()) {
        loadFavorites();
      }
    }
  };

  const handleStartEdit = (item) => {
    setEditingId(item.id);
    setEditingName(item.name || '');
  };

  const handleSaveEdit = (item) => {
    // Update the name in localStorage
    const allFavorites = getFavorites();
    const updated = allFavorites.map(fav =>
      fav.id === item.id ? { ...fav, name: editingName } : fav
    );
    localStorage.setItem(STORAGE_KEYS.FAVORITES, JSON.stringify(updated));

    setEditingId(null);
    loadFavorites();
  };

  const handleCancelEdit = () => {
    setEditingId(null);
    setEditingName('');
  };

  const formatDate = (timestamp) => {
    return new Date(timestamp).toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });
  };

  if (favorites.length === 0) {
    return (
      <div className="py-10">
        <h3 className="font-display text-xl mb-1">No favorites yet</h3>
        <p className="text-sm text-ink/70">Star a progression to keep it here.</p>
      </div>
    );
  }

  return (
    <div>
      <div className="flex items-center justify-between mb-4">
        <h3 className="font-semibold">
          {favorites.length} favorite{favorites.length === 1 ? '' : 's'}
        </h3>
        <button onClick={handleClearAll} className="btn px-3 py-1 text-sm text-cherry border-cherry">
          Clear all
        </button>
      </div>

      <ul className="space-y-3">
        {favorites.map((item) => (
          <li key={item.id} className="rounded-2xl border-2 border-ink/15 p-4 hover:border-ink transition-colors">
            <div className="flex items-center justify-between gap-2 mb-3">
              {editingId === item.id ? (
                <div className="flex items-center gap-2 flex-1">
                  <input
                    type="text"
                    value={editingName}
                    onChange={(e) => setEditingName(e.target.value)}
                    className="field py-1.5 text-sm"
                    placeholder="Progression name"
                    aria-label="Progression name"
                    autoFocus
                  />
                  <button onClick={() => handleSaveEdit(item)} className="btn px-3 py-1 text-sm bg-mint">
                    Save
                  </button>
                  <button onClick={handleCancelEdit} className="btn px-3 py-1 text-sm">
                    Cancel
                  </button>
                </div>
              ) : (
                <>
                  <h4 className="font-display text-lg">{item.name || 'Untitled'}</h4>
                  <button
                    onClick={() => handleStartEdit(item)}
                    className="text-sm font-semibold underline underline-offset-4 decoration-2 hover:decoration-flame"
                  >
                    Rename
                  </button>
                </>
              )}
            </div>

            <div className="flex flex-wrap gap-1.5 mb-2">
              {item.chords.map((chord, index) => (
                <span key={index} className="px-2 py-0.5 rounded-lg bg-sun text-sm font-semibold">
                  {chord.replace('b', '♭').replace('#', '♯')}
                </span>
              ))}
            </div>

            <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-ink/70">
              {item.metadata?.key && item.metadata?.scaleType && (
                <span>
                  {item.metadata.key} {item.metadata.scaleType}
                </span>
              )}
              {item.metadata?.genre && <span className="capitalize">{item.metadata.genre}</span>}
              {item.addedAt && <span>Added {formatDate(item.addedAt)}</span>}
            </div>

            <div className="flex gap-2 mt-3">
              <button
                onClick={() => handleLoadProgression(item)}
                className="btn px-3 py-1 text-sm bg-sun"
                title="Load progression"
              >
                Load
              </button>
              <button
                onClick={() => handleRemoveItem(item.id)}
                className="btn px-3 py-1 text-sm"
                title="Remove from favorites"
              >
                Remove
              </button>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
};

export default FavoritesPanel;
