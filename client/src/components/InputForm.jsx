import { useState, useEffect } from 'react';
import useStore from '../store/useStore';
import modelService from '../services/modelService';
import { SONG_TEMPLATES } from '../constants/songStructure';

const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const InputForm = () => {
  const {
    model,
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
    saveUndoPoint,
    addToast,
    openAbTest,
  } = useStore();

  const [availableGenres, setAvailableGenres] = useState([]);
  const [availableSections, setAvailableSections] = useState([]);
  const [startChord, setStartChord] = useState('');
  const [songTemplateId, setSongTemplateId] = useState(SONG_TEMPLATES[0].id);

  // Genres/sections come from the loaded vocabulary; re-read whenever the model
  // (re)loads, and pull an unknown genre (e.g. "blues" from the library) back to one it knows.
  useEffect(() => {
    if (!model) return;
    const genres = modelService.genres || [];
    setAvailableGenres(genres);
    setAvailableSections(modelService.sections || []);
    if (genres.length && !genres.includes(genre)) {
      setGenre(genres.includes('pop') ? 'pop' : genres[0]);
    }
  }, [model, genre, setGenre]);

  // Seed chord: the typed chord respelled for the vocabulary (Db → C#), or a
  // random pick when the field is empty. Warns and returns null if unknown.
  const resolveSeed = (randomAdventure) => {
    if (!startChord.trim()) return modelService.getRandomStartChord(randomAdventure);
    const seed = modelService.toVocabToken(startChord);
    if (!seed) {
      addToast({
        type: 'warning',
        message: `"${startChord.trim()}" isn't in the model's vocabulary. Try C, Am, G7, Fmaj7, Bdim or Dsus4.`,
      });
    }
    return seed;
  };

  // Shows one generation step. If the user loaded something else meanwhile
  // (library, history, shared link), the run is abandoned: returns false.
  const createStepWriter = () => {
    let shown = null;
    return (progression) => {
      if (shown && useStore.getState().currentProgression !== shown) return false;
      setCurrentProgression(progression);
      shown = useStore.getState().currentProgression;
      return true;
    };
  };

  const handleGenerate = async () => {
    if (isGenerating) return;
    const seed = resolveSeed(adventure);
    if (!seed) return;

    saveUndoPoint();
    setIsGenerating(true);
    setDetectedKey(null);
    const show = createStepWriter();

    try {
      const chords = [seed];
      const durations = [4];
      // predictions[i] holds the model's candidate list for chords[i]; the seed
      // chord (index 0) wasn't predicted, so its slot stays null.
      const predictions = [null];
      const metadata = { genre, section, adventure, octave };

      if (!show({ chords: [...chords], durations: [...durations], predictions: [...predictions], metadata })) return;
      await delay(100);

      // `count` is the total length, and the seed is already one of them.
      for (let i = 0; i < count - 1; i++) {
        const { chord, candidates } = await modelService.predictNextChord(chords, genre, adventure, section);
        chords.push(chord);
        durations.push(4);
        predictions.push(candidates);
        if (!show({ chords: [...chords], durations: [...durations], predictions: [...predictions], metadata })) return;
        await delay(100);
      }

      setDetectedKey(modelService.detectKey(chords));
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
    const seed = resolveSeed(adventure);
    if (!seed) return;

    saveUndoPoint();
    setIsGenerating(true);
    setDetectedKey(null);
    const show = createStepWriter();

    try {
      const chords = [];
      const durations = [];
      const predictions = [];
      const sections = [];

      const pushUpdate = (sectionName, producedInSection) =>
        show({
          chords: [...chords],
          durations: [...durations],
          predictions: [...predictions],
          sections: [...sections, { name: sectionName, length: producedInSection }],
          metadata: { genre, adventure, octave, songForm: template.name },
        });

      for (const sec of template.sections) {
        let produced = 0;

        // The very first chord of the whole song is the seed (lives in section 1).
        if (chords.length === 0) {
          chords.push(seed);
          durations.push(4);
          predictions.push(null);
          produced = 1;
          if (!pushUpdate(sec.name, produced)) return;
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
          if (!pushUpdate(sec.name, produced)) return;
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

  // Open the Adventure A/B test using a fixed seed so both compared
  // progressions start from the same chord.
  const handleOpenAbTest = () => {
    const seed = resolveSeed(50);
    if (seed) openAbTest(seed);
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
              max="6"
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
