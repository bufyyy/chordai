/**
 * Song-structure presets and section styling.
 *
 * Each template is an ordered list of sections; the generator produces every
 * section conditioned on its own <SECTION=...> token (the model's main
 * contribution) while carrying chord context across boundaries so the song
 * flows and stays in a coherent key. Section names must exist in the model
 * vocabulary (intro, verse, chorus, bridge, outro, other, any).
 */
export const SONG_TEMPLATES = [
  {
    id: 'pop',
    name: 'Pop Song',
    summary: 'Intro, verse, chorus, bridge, chorus, outro',
    sections: [
      { name: 'intro', length: 2 },
      { name: 'verse', length: 4 },
      { name: 'chorus', length: 4 },
      { name: 'bridge', length: 2 },
      { name: 'chorus', length: 4 },
      { name: 'outro', length: 2 },
    ],
  },
  {
    id: 'verse-chorus',
    name: 'Verse / Chorus',
    summary: 'Verse, chorus, verse, chorus',
    sections: [
      { name: 'verse', length: 4 },
      { name: 'chorus', length: 4 },
      { name: 'verse', length: 4 },
      { name: 'chorus', length: 4 },
    ],
  },
  {
    id: 'ballad',
    name: 'Ballad',
    summary: 'Intro, verse, chorus, bridge, outro',
    sections: [
      { name: 'intro', length: 2 },
      { name: 'verse', length: 4 },
      { name: 'chorus', length: 4 },
      { name: 'bridge', length: 2 },
      { name: 'outro', length: 2 },
    ],
  },
];

// `tile` colours the chord cards of that section; `pill` is the matching label chip.
const SECTION_STYLES = {
  intro: { label: 'Intro', tile: 'bg-powder', pill: 'bg-powder text-ink border-ink' },
  verse: { label: 'Verse', tile: 'bg-mint', pill: 'bg-mint text-ink border-ink' },
  chorus: { label: 'Chorus', tile: 'bg-sun', pill: 'bg-sun text-ink border-ink' },
  bridge: { label: 'Bridge', tile: 'bg-blush', pill: 'bg-blush text-ink border-ink' },
  outro: { label: 'Outro', tile: 'bg-powder', pill: 'bg-powder text-ink border-ink' },
  other: { label: 'Section', tile: 'bg-white', pill: 'bg-white text-ink border-ink' },
  any: { label: 'Any', tile: 'bg-white', pill: 'bg-white text-ink border-ink' },
};

export const sectionStyle = (name) =>
  SECTION_STYLES[name] || SECTION_STYLES.other;

/**
 * Expand a sections array ([{ name, length }]) into a per-chord name list,
 * so the display/player can look up which section a chord index belongs to.
 */
export const sectionNameByIndex = (sections, chordCount) => {
  const result = new Array(chordCount).fill(null);
  if (!Array.isArray(sections)) return result;
  let cursor = 0;
  for (const section of sections) {
    const len = Number(section?.length) || 0;
    for (let i = 0; i < len && cursor < chordCount; i++, cursor++) {
      result[cursor] = section.name;
    }
  }
  return result;
};
