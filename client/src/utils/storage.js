/**
 * LocalStorage utilities for ChordAI
 * Handles history, favorites, and settings persistence
 */

export const STORAGE_KEYS = {
  HISTORY: 'chordai_history',
  FAVORITES: 'chordai_favorites',
  SETTINGS: 'chordai_settings',
  ONBOARDING: 'chordai_onboarding_completed',
  SESSION: 'chordai_session', // current progression and form inputs (zustand persist)
};

const MAX_HISTORY_ITEMS = 20;

// Until 2026-12-14 (v1.2.0 stack upgrade) octave numbers were one higher:
// "octave 4" played C3. Entries saved before then are shifted down once and
// marked, so they sound where they did when they were saved.
const SCIENTIFIC_OCTAVE_SINCE = Date.parse('2026-12-14T10:00:00Z');

function fixLegacyOctave(item) {
  const meta = item?.metadata;
  const savedAt = Date.parse(meta?.timestamp ?? item?.addedAt);
  if (!Number.isFinite(meta?.octave) || meta.octaveFixed || !(savedAt < SCIENTIFIC_OCTAVE_SINCE)) {
    return item;
  }
  return { ...item, metadata: { ...meta, octave: Math.max(1, meta.octave - 1), octaveFixed: true } };
}

/** Rewrite saved history and favorites from before the octave change. Safe to run every start. */
export function migrateLegacyOctaves() {
  for (const [key, read] of [
    [STORAGE_KEYS.HISTORY, getHistory],
    [STORAGE_KEYS.FAVORITES, getFavorites],
  ]) {
    const list = read();
    const fixed = list.map(fixLegacyOctave);
    if (fixed.some((item, i) => item !== list[i])) {
      try {
        localStorage.setItem(key, JSON.stringify(fixed));
      } catch (error) {
        console.error('Error migrating saved octaves:', error);
      }
    }
  }
}

/**
 * Save progression to history
 */
export function saveToHistory(progression) {
  try {
    const history = getHistory();

    const metadata = {
      genre: progression.genre,
      mood: progression.mood,
      key: progression.key,
      scaleType: progression.scaleType,
      octave: progression.octave,
      section: progression.section,
      timestamp: new Date().toISOString(),
    };

    // Same chords already in history → refresh that entry to the top instead
    // of stacking duplicates (loading from history re-triggers the auto-save).
    const chordsKey = JSON.stringify(progression.chords);
    const existingIndex = history.findIndex(
      (item) => JSON.stringify(item.chords) === chordsKey,
    );
    if (existingIndex !== -1) {
      const [existing] = history.splice(existingIndex, 1);
      if (progression.durations) {
        existing.durations = progression.durations;
      }
      const definedMeta = Object.fromEntries(
        Object.entries(metadata).filter(([, value]) => value !== undefined),
      );
      existing.metadata = { ...existing.metadata, ...definedMeta };
      history.unshift(existing);
      localStorage.setItem(STORAGE_KEYS.HISTORY, JSON.stringify(history));
      return existing;
    }

    const entry = {
      id: Date.now(),
      chords: progression.chords,
      durations: progression.durations,
      metadata,
    };

    // Add to beginning
    history.unshift(entry);

    // Limit to MAX_HISTORY_ITEMS
    const trimmed = history.slice(0, MAX_HISTORY_ITEMS);

    localStorage.setItem(STORAGE_KEYS.HISTORY, JSON.stringify(trimmed));
    return entry;
  } catch (error) {
    console.error('Error saving to history:', error);
    return null;
  }
}

/**
 * Get history
 */
export function getHistory() {
  try {
    const data = localStorage.getItem(STORAGE_KEYS.HISTORY);
    return data ? JSON.parse(data) : [];
  } catch (error) {
    console.error('Error reading history:', error);
    return [];
  }
}

/**
 * Clear history
 */
export function clearHistory() {
  try {
    localStorage.removeItem(STORAGE_KEYS.HISTORY);
    return true;
  } catch (error) {
    console.error('Error clearing history:', error);
    return false;
  }
}

/**
 * Delete history item
 */
export function deleteHistoryItem(id) {
  try {
    const history = getHistory();
    const filtered = history.filter(item => item.id !== id);
    localStorage.setItem(STORAGE_KEYS.HISTORY, JSON.stringify(filtered));
    return true;
  } catch (error) {
    console.error('Error deleting history item:', error);
    return false;
  }
}

/**
 * Save to favorites
 */
export function saveToFavorites(progression) {
  try {
    const favorites = getFavorites();

    // Check if already exists
    const exists = favorites.some(fav => fav.id === progression.id);
    if (exists) {
      return false;
    }

    const entry = {
      id: progression.id || Date.now(),
      chords: progression.chords,
      durations: progression.durations,
      metadata: progression.metadata || {},
      name: progression.name || `Progression ${favorites.length + 1}`,
      addedAt: new Date().toISOString(),
    };

    favorites.push(entry);
    localStorage.setItem(STORAGE_KEYS.FAVORITES, JSON.stringify(favorites));
    return entry;
  } catch (error) {
    console.error('Error saving to favorites:', error);
    return null;
  }
}

/**
 * Get favorites
 */
export function getFavorites() {
  try {
    const data = localStorage.getItem(STORAGE_KEYS.FAVORITES);
    return data ? JSON.parse(data) : [];
  } catch (error) {
    console.error('Error reading favorites:', error);
    return [];
  }
}

/**
 * Remove from favorites
 */
export function removeFromFavorites(id) {
  try {
    const favorites = getFavorites();
    const filtered = favorites.filter(item => item.id !== id);
    localStorage.setItem(STORAGE_KEYS.FAVORITES, JSON.stringify(filtered));
    return true;
  } catch (error) {
    console.error('Error removing from favorites:', error);
    return false;
  }
}

/**
 * Check if progression is in favorites
 */
export function isInFavorites(id) {
  try {
    const favorites = getFavorites();
    return favorites.some(fav => fav.id === id);
  } catch {
    return false;
  }
}

/**
 * Clear favorites
 */
export function clearFavorites() {
  try {
    localStorage.removeItem(STORAGE_KEYS.FAVORITES);
    return true;
  } catch (error) {
    console.error('Error clearing favorites:', error);
    return false;
  }
}

/**
 * Save settings
 */
export function saveSettings(settings) {
  try {
    localStorage.setItem(STORAGE_KEYS.SETTINGS, JSON.stringify(settings));
    return true;
  } catch (error) {
    console.error('Error saving settings:', error);
    return false;
  }
}

/**
 * Get settings
 */
export function getSettings() {
  try {
    const data = localStorage.getItem(STORAGE_KEYS.SETTINGS);
    return { ...getDefaultSettings(), ...(data ? JSON.parse(data) : {}) };
  } catch (error) {
    console.error('Error reading settings:', error);
    return getDefaultSettings();
  }
}

/**
 * Default settings
 */
export function getDefaultSettings() {
  return {
    audioQuality: 'high',
    defaultTempo: 120,
    autoSaveHistory: true,
  };
}

/**
 * Update setting
 */
export function updateSetting(key, value) {
  try {
    const settings = getSettings();
    settings[key] = value;
    return saveSettings(settings);
  } catch (error) {
    console.error('Error updating setting:', error);
    return false;
  }
}

/**
 * Check if onboarding is completed
 */
export function isOnboardingCompleted() {
  try {
    return localStorage.getItem(STORAGE_KEYS.ONBOARDING) === 'true';
  } catch {
    return false;
  }
}

/**
 * Mark onboarding as completed
 */
export function completeOnboarding() {
  try {
    localStorage.setItem(STORAGE_KEYS.ONBOARDING, 'true');
    return true;
  } catch (error) {
    console.error('Error completing onboarding:', error);
    return false;
  }
}

/**
 * Reset onboarding
 */
export function resetOnboarding() {
  try {
    localStorage.removeItem(STORAGE_KEYS.ONBOARDING);
    return true;
  } catch (error) {
    console.error('Error resetting onboarding:', error);
    return false;
  }
}

/**
 * Export all data
 */
export function exportAllData() {
  return {
    history: getHistory(),
    favorites: getFavorites(),
    settings: getSettings(),
    exportedAt: new Date().toISOString(),
  };
}

const isProgressionList = (list) =>
  Array.isArray(list) &&
  list.every(
    (item) =>
      item &&
      Array.isArray(item.chords) &&
      item.chords.length > 0 &&
      item.chords.every((chord) => typeof chord === 'string'),
  );

/**
 * Import a backup made by exportAllData. Nothing is written unless every
 * present section is well formed; unknown or mistyped settings are dropped.
 */
export function importData(data) {
  try {
    const { history, favorites, settings } = data ?? {};
    const defaults = getDefaultSettings();
    if (
      (history === undefined && favorites === undefined && settings === undefined) ||
      (history !== undefined && !isProgressionList(history)) ||
      (favorites !== undefined && !isProgressionList(favorites)) ||
      (settings !== undefined && (typeof settings !== 'object' || settings === null))
    ) {
      return false;
    }

    if (history) localStorage.setItem(STORAGE_KEYS.HISTORY, JSON.stringify(history.map(fixLegacyOctave)));
    if (favorites) localStorage.setItem(STORAGE_KEYS.FAVORITES, JSON.stringify(favorites.map(fixLegacyOctave)));
    if (settings) {
      const known = Object.keys(defaults).filter((key) => typeof settings[key] === typeof defaults[key]);
      const clean = Object.fromEntries(known.map((key) => [key, settings[key]]));
      localStorage.setItem(STORAGE_KEYS.SETTINGS, JSON.stringify(clean));
    }
    return true;
  } catch (error) {
    console.error('Error importing data:', error);
    return false;
  }
}

/**
 * Clear all data
 */
export function clearAllData() {
  try {
    Object.values(STORAGE_KEYS).forEach(key => {
      localStorage.removeItem(key);
    });
    return true;
  } catch (error) {
    console.error('Error clearing all data:', error);
    return false;
  }
}

/**
 * Get storage usage (in KB)
 */
export function getStorageUsage() {
  try {
    let total = 0;
    Object.values(STORAGE_KEYS).forEach(key => {
      const data = localStorage.getItem(key);
      if (data) {
        total += new Blob([data]).size;
      }
    });
    return (total / 1024).toFixed(2); // KB
  } catch {
    return '0';
  }
}
