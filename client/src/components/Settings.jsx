import { useState, useEffect } from 'react';
import {
  getSettings,
  updateSetting,
  clearHistory,
  clearFavorites,
  clearAllData,
  getStorageUsage,
  exportAllData,
  importData,
  resetOnboarding,
} from '../utils/storage';
import useStore from '../store/useStore';
import { getAudioEngine } from '../services/audioEngine';
import useModal from '../hooks/useModal';

/**
 * Settings panel component
 * Manages app settings, data, and preferences
 */
function Settings({ isOpen, onClose }) {
  const { addToast } = useStore();
  const [settings, setSettings] = useState(getSettings());
  const [storageUsage, setStorageUsage] = useState('0');
  const [activeTab, setActiveTab] = useState('general');
  const dialogRef = useModal(isOpen);

  useEffect(() => {
    if (isOpen) {
      setSettings(getSettings());
      setStorageUsage(getStorageUsage());
    }
  }, [isOpen]);

  const handleSettingChange = (key, value) => {
    updateSetting(key, value);
    setSettings({ ...settings, [key]: value });

    if (key === 'audioQuality') {
      getAudioEngine().setAudioQuality(value);
    }

    addToast({
      type: 'success',
      message: 'Setting updated successfully',
    });
  };

  const handleClearHistory = () => {
    if (confirm('Are you sure you want to clear all history? This cannot be undone.')) {
      clearHistory();
      setStorageUsage(getStorageUsage());
      addToast({
        type: 'success',
        message: 'History cleared successfully',
      });
    }
  };

  const handleClearFavorites = () => {
    if (confirm('Are you sure you want to clear all favorites? This cannot be undone.')) {
      clearFavorites();
      setStorageUsage(getStorageUsage());
      addToast({
        type: 'success',
        message: 'Favorites cleared successfully',
      });
    }
  };

  const handleClearAllData = () => {
    if (
      confirm(
        'Clear ALL data, including history, favorites and settings? This cannot be undone.',
      )
    ) {
      clearAllData();
      setStorageUsage(getStorageUsage());
      addToast({
        type: 'success',
        message: 'All data cleared successfully',
      });
      setTimeout(() => window.location.reload(), 1000);
    }
  };

  const handleExport = () => {
    try {
      const data = exportAllData();
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `chordai-backup-${new Date().toISOString().split('T')[0]}.json`;
      a.click();
      URL.revokeObjectURL(url);
      addToast({
        type: 'success',
        message: 'Data exported successfully',
      });
    } catch {
      addToast({
        type: 'error',
        message: 'Failed to export data',
      });
    }
  };

  const handleImport = (event) => {
    const file = event.target.files[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const data = JSON.parse(e.target.result);
        if (!importData(data)) throw new Error('Invalid backup');
        setSettings(getSettings());
        setStorageUsage(getStorageUsage());
        addToast({
          type: 'success',
          message: 'Data imported successfully',
        });
        setTimeout(() => window.location.reload(), 1000);
      } catch {
        addToast({
          type: 'error',
          message: 'Failed to import data. Invalid file format.',
        });
      }
    };
    reader.readAsText(file);
  };

  const handleResetTutorial = () => {
    resetOnboarding();
    addToast({
      type: 'success',
      message: 'Tutorial reset. Reload the page to see it again.',
    });
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-150 flex items-center justify-center p-4 bg-ink/50 animate-fade-in">
      <div
        ref={dialogRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label="Settings"
        className="outline-hidden bg-white rounded-[28px] border-2 border-ink shadow-hard max-w-xl w-full max-h-[90vh] overflow-hidden flex flex-col animate-scale-in"
      >
        <div className="p-6 pb-4 flex items-center justify-between">
          <h2 className="font-display text-3xl">Settings</h2>
          <button onClick={onClose} className="btn w-10 h-10 p-0" aria-label="Close">
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        <div className="px-6">
          <div className="inline-flex rounded-full border-2 border-ink p-1">
            {['general', 'audio', 'data'].map((tab) => (
              <button
                key={tab}
                onClick={() => setActiveTab(tab)}
                aria-pressed={activeTab === tab}
                className={`px-4 py-1.5 rounded-full text-sm font-semibold capitalize transition-colors ${
                  activeTab === tab ? 'bg-ink text-white' : 'hover:bg-blush-soft'
                }`}
              >
                {tab}
              </button>
            ))}
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-6">
          {activeTab === 'general' && (
            <div className="space-y-6">
              <SettingItem label="Auto-save history" description="Save every generated progression to history">
                <input
                  type="checkbox"
                  checked={settings.autoSaveHistory}
                  onChange={(e) => handleSettingChange('autoSaveHistory', e.target.checked)}
                  className="w-5 h-5 accent-ink"
                />
              </SettingItem>

              <SettingItem label="Tutorial" description="Show the intro walkthrough again on next load">
                <button onClick={handleResetTutorial} className="btn text-sm">
                  Reset tutorial
                </button>
              </SettingItem>
            </div>
          )}

          {activeTab === 'audio' && (
            <div className="space-y-6">
              <SettingItem label="Audio quality" description="Higher quality uses more CPU">
                <select
                  value={settings.audioQuality}
                  onChange={(e) => handleSettingChange('audioQuality', e.target.value)}
                  className="field py-2"
                >
                  <option value="high">High</option>
                  <option value="medium">Medium</option>
                  <option value="low">Low</option>
                </select>
              </SettingItem>

              <SettingItem label="Default tempo" description="BPM used when the app opens">
                <input
                  type="number"
                  min="60"
                  max="180"
                  value={settings.defaultTempo}
                  onChange={(e) => handleSettingChange('defaultTempo', parseInt(e.target.value))}
                  className="field py-2 w-24"
                />
              </SettingItem>
            </div>
          )}

          {activeTab === 'data' && (
            <div className="space-y-6">
              <div className="rounded-2xl bg-blush-soft p-4">
                <div className="text-sm">Storage usage</div>
                <div className="font-display text-3xl">{storageUsage} KB</div>
              </div>

              <div className="grid sm:grid-cols-2 gap-3">
                <button onClick={handleExport} className="btn py-3">
                  Export all data
                </button>
                <label className="btn py-3 cursor-pointer">
                  Import data
                  <input type="file" accept=".json" onChange={handleImport} className="hidden" />
                </label>
              </div>

              <div className="pt-4 border-t-2 border-ink/10 space-y-3">
                <p className="text-sm text-ink/70">These can&apos;t be undone.</p>
                <div className="grid sm:grid-cols-2 gap-3">
                  <button onClick={handleClearHistory} className="btn py-3 text-cherry border-cherry">
                    Clear history
                  </button>
                  <button onClick={handleClearFavorites} className="btn py-3 text-cherry border-cherry">
                    Clear favorites
                  </button>
                </div>
                <button onClick={handleClearAllData} className="btn w-full py-3 bg-cherry border-cherry text-white">
                  Clear all data
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function SettingItem({ label, description, children }) {
  return (
    <div className="flex items-center justify-between gap-4">
      <div className="flex-1">
        <div className="font-semibold">{label}</div>
        {description && <div className="text-sm text-ink/70 mt-0.5">{description}</div>}
      </div>
      <div className="shrink-0">{children}</div>
    </div>
  );
}

export default Settings;
