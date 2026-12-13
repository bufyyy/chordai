import { useState, useEffect } from 'react';
import useStore from '../store/useStore';
import modelService from '../services/modelService';
import { SONG_TEMPLATES } from '../constants/songStructure';

const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const InputForm = () => {
  const {
    genre,
    section,
    adventure,
    octave,
    count,
    isGenerating,
    setGenre,
    setSection,
    setAdventure,
    setOctave,
    setCount,
    setCurrentProgression,
    setDetectedKey,
    setIsGenerating,
    addToast,
    openAbTest,
  } = useStore();

  const [availableGenres, setAvailableGenres] = useState([]);
  const [availableSections, setAvailableSections] = useState([]);
  const [startChord, setStartChord] = useState('');
  const [songTemplateId, setSongTemplateId] = useState(SONG_TEMPLATES[0].id);

  const normalizeStartChord = (input) => {
    if (!input) return '';

    const trimmed = input.trim();
    if (!trimmed) return '';

    const first = trimmed.charAt(0).toUpperCase();
    const rest = trimmed.slice(1);
    const normalizedCase = `${first}${rest}`;

    // v3 vocabulary uses "#" natively (e.g., F#, C#), so keep the sharp as typed.
    return normalizedCase;
  };

  // Fetch genres on mount
  useEffect(() => {
    const fetchGenres = async () => {
      try {
        await modelService.loadModel();
        if (modelService.genres && modelService.genres.length > 0) {
          const genres = modelService.genres;
          setAvailableGenres(genres);
          if (!genres.includes(genre) && genres.length > 0) {
            setGenre(genres[0]);
          }
        }
        if (modelService.sections && modelService.sections.length > 0) {
          setAvailableSections(modelService.sections);
        }
      } catch (error) {
        console.error('Failed to load genres:', error);
      }
    };

    fetchGenres();
  }, [setGenre, genre]);

  const handleGenerate = async () => {
    if (isGenerating) return;

    setIsGenerating(true);
    setCurrentProgression({ chords: [], durations: [] });
    setDetectedKey(null);

    try {
      let currentChords = [];

      // Determine Starting Chord
      // If user provided input, use it. Otherwise, pick random.
      let initialChord = normalizeStartChord(startChord);
      if (!initialChord) {
        initialChord = modelService.getRandomStartChord(adventure);
      }

      // Validate user-provided start chord against the loaded vocabulary.
      if (startChord.trim()) {
        const isValidStartChord = modelService.chords?.includes(initialChord);
        if (!isValidStartChord) {
          addToast({
            type: 'warning',
            message: 'Start chord not found in model vocabulary. Try a simpler chord (e.g., C, Am, G7).',
          });
          setIsGenerating(false);
          return;
        }
      }

      currentChords.push(initialChord);
      let currentDurations = [4];
      // predictions[i] holds the model's candidate list for chords[i]; the seed
      // chord (index 0) wasn't predicted, so its slot stays null.
      let currentPredictions = [null];

      // Update state immediately with the first chord
      setCurrentProgression({
        chords: [...currentChords],
        durations: [...currentDurations],
        predictions: [...currentPredictions],
        metadata: { genre, section, adventure, octave }
      });
      await new Promise(r => setTimeout(r, 100));

      // Generation Loop
      // We already have 1 chord. Generate 'count' MORE? Or 'count' TOTAL?
      // User input usually implies "I want a 4 chord progression".
      // So loop (count - 1) times.
      const loops = Math.max(0, count - 1);

      for (let i = 0; i < loops; i++) {
        const { chord: nextChord, candidates } = await modelService.predictNextChord(
          currentChords, genre, adventure, section
        );
        currentChords.push(nextChord);
        currentDurations.push(4);
        currentPredictions.push(candidates);

        setCurrentProgression({
          chords: [...currentChords],
          durations: [...currentDurations],
          predictions: [...currentPredictions],
          metadata: { genre, section, adventure, octave }
        });

        await new Promise(r => setTimeout(r, 100));
      }

      // Detect Key
      const detectedKey = modelService.detectKey(currentChords);
      setDetectedKey(detectedKey);

    } catch (error) {
      console.error('Error generating progression:', error);
      addToast({ type: 'error', message: 'Failed to generate progression. Please try again.' });
    } finally {
      setIsGenerating(false);
    }
  };

  // Generate a full multi-section song: each section is produced with its own
  // <SECTION=...> token (showcasing section conditioning), while chord context
  // carries across boundaries so the song flows and stays in one key.
  const handleGenerateSong = async (template) => {
    if (isGenerating || !template) return;

    setIsGenerating(true);
    setCurrentProgression({ chords: [], durations: [] });
    setDetectedKey(null);

    try {
      // Seed chord: validated user input or an adventure-based random pick.
      let seed = normalizeStartChord(startChord);
      if (seed) {
        if (!modelService.chords?.includes(seed)) {
          addToast({
            type: 'warning',
            message: 'Start chord not found in model vocabulary. Try a simpler chord (e.g., C, Am, G7).',
          });
          setIsGenerating(false);
          return;
        }
      } else {
        seed = modelService.getRandomStartChord(adventure);
      }

      const chords = [];
      const durations = [];
      const predictions = [];
      const sections = [];

      const pushUpdate = (sectionName, producedInSection) => {
        setCurrentProgression({
          chords: [...chords],
          durations: [...durations],
          predictions: [...predictions],
          sections: [...sections, { name: sectionName, length: producedInSection }],
          metadata: { genre, adventure, octave, songForm: template.name },
        });
      };

      for (const sec of template.sections) {
        let produced = 0;

        // The very first chord of the whole song is the seed (lives in section 1).
        if (chords.length === 0) {
          chords.push(seed);
          durations.push(4);
          predictions.push(null);
          produced = 1;
          pushUpdate(sec.name, produced);
          await delay(80);
        }

        while (produced < sec.length) {
          const { chord, candidates } = await modelService.predictNextChord(
            chords, genre, adventure, sec.name
          );
          chords.push(chord);
          durations.push(4);
          predictions.push(candidates);
          produced += 1;
          pushUpdate(sec.name, produced);
          await delay(80);
        }

        sections.push({ name: sec.name, length: produced });
      }

      setDetectedKey(modelService.detectKey(chords));
    } catch (error) {
      console.error('Error generating song:', error);
      addToast({ type: 'error', message: 'Failed to generate song. Please try again.' });
    } finally {
      setIsGenerating(false);
    }
  };

  // Open the Adventure A/B test using a fixed seed (validated user input or a
  // random pick) so both compared progressions start from the same chord.
  const handleOpenAbTest = () => {
    let seed = normalizeStartChord(startChord);
    if (seed) {
      if (!modelService.chords?.includes(seed)) {
        addToast({
          type: 'warning',
          message: 'Start chord not found in model vocabulary. Try a simpler chord (e.g., C, Am, G7).',
        });
        return;
      }
    } else {
      seed = modelService.getRandomStartChord(50);
    }
    openAbTest(seed);
  };

  const selectedTemplate = SONG_TEMPLATES.find((t) => t.id === songTemplateId);
  const capitalize = (v) => v.charAt(0).toUpperCase() + v.slice(1);

  return (
    <div className="panel">
      <h2 className="font-display text-2xl mb-6">Make a progression</h2>

      <div className="space-y-5">
        <div>
          <label htmlFor="start-chord" className="label">
            Start chord <span className="font-normal text-ink/70">(optional)</span>
          </label>
          <input
            id="start-chord"
            type="text"
            value={startChord}
            onChange={(e) => setStartChord(e.target.value)}
            placeholder="C, Am, G7… empty picks one at random"
            className="field"
            disabled={isGenerating}
          />
        </div>

        <div className="grid grid-cols-2 gap-4">
          <div>
            <label htmlFor="genre" className="label">Genre</label>
            <select
              id="genre"
              value={genre}
              onChange={(e) => setGenre(e.target.value)}
              className="field"
              disabled={isGenerating}
            >
              {availableGenres.length > 0 ? (
                availableGenres.map((g) => (
                  <option key={g} value={g}>
                    {capitalize(g)}
                  </option>
                ))
              ) : (
                <option>Loading genres…</option>
              )}
            </select>
          </div>

          <div>
            <label htmlFor="section" className="label">Section</label>
            <select
              id="section"
              value={section}
              onChange={(e) => setSection(e.target.value)}
              className="field"
              disabled={isGenerating}
            >
              {availableSections.length > 0 ? (
                availableSections.map((s) => (
                  <option key={s} value={s}>
                    {capitalize(s)}
                  </option>
                ))
              ) : (
                <option value="any">Any</option>
              )}
            </select>
          </div>
        </div>

        <div>
          <label htmlFor="adventure" className="label flex justify-between">
            <span>Adventure</span>
            <span className="tabular-nums">{adventure}%</span>
          </label>
          <input
            id="adventure"
            type="range"
            min="0"
            max="100"
            value={adventure}
            onChange={(e) => setAdventure(Number(e.target.value))}
            className="slider"
            disabled={isGenerating}
          />
          <div className="flex justify-between text-xs text-ink/70 mt-1">
            <span>Safe</span>
            <span>Natural</span>
            <span>Experimental</span>
          </div>
          <button
            type="button"
            onClick={handleOpenAbTest}
            disabled={isGenerating}
            data-testid="open-ab-test"
            className="btn w-full mt-3 text-sm"
          >
            Compare safe vs. experimental
          </button>
        </div>

        <div className="grid grid-cols-2 gap-4">
          <div>
            <label htmlFor="count" className="label">Chords</label>
            <input
              id="count"
              type="number"
              min="1"
              max="16"
              value={count}
              onChange={(e) => setCount(Number(e.target.value))}
              className="field"
              disabled={isGenerating}
            />
          </div>

          <div>
            <label htmlFor="octave" className="label">Octave</label>
            <input
              id="octave"
              type="number"
              min="1"
              max="7"
              value={octave}
              onChange={(e) => setOctave(Number(e.target.value))}
              className="field"
              disabled={isGenerating}
            />
          </div>
        </div>

        <button
          onClick={handleGenerate}
          disabled={isGenerating}
          className="btn btn-primary w-full py-4 text-lg"
        >
          {isGenerating ? (
            <>
              <svg className="animate-spin h-5 w-5" fill="none" viewBox="0 0 24 24" aria-hidden="true">
                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
              </svg>
              Generating…
            </>
          ) : (
            'Generate progression'
          )}
        </button>

        <div className="rounded-2xl bg-powder/40 p-4">
          <h3 className="font-semibold">Build a full song</h3>
          <p className="text-sm mt-1 mb-3">
            Every section is generated with its own section type, in one key.
          </p>
          <div className="flex gap-2">
            <select
              value={songTemplateId}
              onChange={(e) => setSongTemplateId(e.target.value)}
              disabled={isGenerating}
              aria-label="Song structure template"
              className="field flex-1 min-w-0 py-2 text-sm"
            >
              {SONG_TEMPLATES.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
            <button
              onClick={() => handleGenerateSong(selectedTemplate)}
              disabled={isGenerating}
              data-testid="generate-song"
              className="btn shrink-0 text-sm"
            >
              Generate song
            </button>
          </div>
          <p className="text-xs mt-2">{selectedTemplate?.summary}</p>
        </div>
      </div>
    </div>
  );
};

export default InputForm;
