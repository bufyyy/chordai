import { useState, useEffect } from 'react';
import useStore from '../store/useStore';
import { getHistory, deleteHistoryItem, clearHistory } from '../utils/storage';

const HistoryPanel = ({ isOpen }) => {
  const [history, setHistory] = useState([]);
  const { currentProgression, loadProgression, setGenre, setMood, setKey, setScaleType } =
    useStore();

  useEffect(() => {
    if (!isOpen) return;
    loadHistory();
  }, [isOpen, currentProgression]);

  const loadHistory = () => {
    const data = getHistory();
    setHistory(data);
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

  const handleDeleteItem = (id) => {
    if (deleteHistoryItem(id)) {
      loadHistory();
    }
  };

  const handleClearAll = () => {
    if (window.confirm('Are you sure you want to clear all history?')) {
      if (clearHistory()) {
        loadHistory();
      }
    }
  };

  const formatDate = (timestamp) => {
    const date = new Date(timestamp);
    const now = new Date();
    const diff = now - date;
    const seconds = Math.floor(diff / 1000);
    const minutes = Math.floor(seconds / 60);
    const hours = Math.floor(minutes / 60);
    const days = Math.floor(hours / 24);

    if (days > 0) return `${days}d ago`;
    if (hours > 0) return `${hours}h ago`;
    if (minutes > 0) return `${minutes}m ago`;
    return 'Just now';
  };

  if (history.length === 0) {
    return (
      <div className="py-10">
        <h3 className="font-display text-xl mb-1">No history yet</h3>
        <p className="text-sm text-ink/70">Every progression you generate is saved here.</p>
      </div>
    );
  }

  return (
    <div>
      <div className="flex items-center justify-between mb-4">
        <h3 className="font-semibold">
          {history.length} progression{history.length === 1 ? '' : 's'}
        </h3>
        <button onClick={handleClearAll} className="btn px-3 py-1 text-sm text-cherry border-cherry">
          Clear all
        </button>
      </div>

      <ul className="space-y-3">
        {history.map((item) => (
          <li key={item.id} className="rounded-2xl border-2 border-ink/15 p-4 hover:border-ink transition-colors">
            <div className="flex flex-wrap gap-1.5 mb-2">
              {item.chords.map((chord, index) => (
                <span key={index} className="px-2 py-0.5 rounded-lg bg-blush-soft text-sm font-semibold">
                  {chord.replace('b', '♭').replace('#', '♯')}
                </span>
              ))}
            </div>

            {item.metadata && (
              <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-ink/70">
                {item.metadata.key && item.metadata.scaleType && (
                  <span>
                    {item.metadata.key} {item.metadata.scaleType}
                  </span>
                )}
                {item.metadata.genre && <span className="capitalize">{item.metadata.genre}</span>}
                {item.metadata.mood && <span className="capitalize">{item.metadata.mood}</span>}
                {item.metadata.timestamp && <span>{formatDate(item.metadata.timestamp)}</span>}
              </div>
            )}

            <div className="flex gap-2 mt-3">
              <button
                onClick={() => handleLoadProgression(item)}
                className="btn px-3 py-1 text-sm bg-sun"
                title="Load progression"
              >
                Load
              </button>
              <button
                onClick={() => handleDeleteItem(item.id)}
                className="btn px-3 py-1 text-sm"
                title="Delete"
                aria-label="Delete from history"
              >
                Delete
              </button>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
};

export default HistoryPanel;
