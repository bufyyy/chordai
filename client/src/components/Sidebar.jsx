import { useState } from 'react';
import HistoryPanel from './HistoryPanel';
import FavoritesPanel from './FavoritesPanel';

const TABS = [
  { id: 'history', label: 'History' },
  { id: 'favorites', label: 'Favorites' },
];

const Sidebar = ({ isOpen, onClose }) => {
  const [activeTab, setActiveTab] = useState('history');

  if (!isOpen) return null;

  return (
    <>
      <div className="fixed inset-0 bg-ink/40 z-40 md:hidden" onClick={onClose} />

      <aside className="fixed right-0 top-0 h-full w-full md:w-96 bg-white border-l-2 border-ink z-50 flex flex-col animate-slide-in-right">
        <div className="flex items-center justify-between p-5">
          <h2 className="font-display text-2xl">Saved</h2>
          <button onClick={onClose} className="btn w-10 h-10 p-0" aria-label="Close">
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        <div className="px-5 pb-4">
          <div className="flex rounded-full border-2 border-ink p-1">
            {TABS.map((tab) => (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                aria-pressed={activeTab === tab.id}
                className={`flex-1 py-1.5 rounded-full text-sm font-semibold transition-colors ${
                  activeTab === tab.id ? 'bg-ink text-white' : 'hover:bg-blush-soft'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex-1 overflow-y-auto px-5 pb-5">
          {activeTab === 'history' ? <HistoryPanel isOpen={isOpen} /> : <FavoritesPanel isOpen={isOpen} />}
        </div>
      </aside>
    </>
  );
};

export default Sidebar;
