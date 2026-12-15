# 🎵 ChordAI - AI-Powered Chord Progression Generator

<div align="center">

**Create unique, genre-specific chord progressions using deep learning**

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](https://opensource.org/licenses/MIT)
[![React](https://img.shields.io/badge/React-19-61DAFB?logo=react)](https://react.dev/)
[![TensorFlow.js](https://img.shields.io/badge/TensorFlow.js-4.22-FF6F00?logo=tensorflow)](https://www.tensorflow.org/js)
[![Vite](https://img.shields.io/badge/Vite-8-646CFF?logo=vite)](https://vite.dev/)

[Live Demo](https://chordai.vercel.app) • [Report Bug](https://github.com/bufyyy/chordai/issues) • [Request Feature](https://github.com/bufyyy/chordai/issues)

</div>

---

## 📖 Table of Contents

- [About](#about)
- [Features](#features)
- [Tech Stack](#tech-stack)
- [Getting Started](#getting-started)
- [Usage](#usage)
- [Architecture](#architecture)
- [License](#license)

---

## 🎯 About

ChordAI is an intelligent chord progression generator that leverages deep learning to create musically coherent and genre-specific chord progressions. Built with TensorFlow.js and React, it runs **entirely in the browser** with no backend required.

### The Problem

Musicians and composers often face creative blocks when writing chord progressions. While there are countless possibilities, finding progressions that sound good and fit a specific genre can be time-consuming.

### The Solution

ChordAI uses an **LSTM neural network** trained on the **Chordonomicon** dataset (600,000+ songs) to generate new, unique progressions that maintain musical coherence while offering creative variety. Generation can be conditioned on genre and on song section (verse, chorus, bridge…).

---

## ✨ Features

### 🎹 Core Functionality

- **AI-Powered Generation**: LSTM model running client-side with TensorFlow.js
- **13 Genres**: Classical, Disco, Electronic, Funk, Hip Hop, Jazz, Latin, Metal, Pop, Punk, Reggae, Rock, Soul
- **Start Chord Selection**: Choose a starting chord or let AI pick one based on adventure level
- **Adventure Slider**: Control creativity from Safe (predictable) to Experimental (chaotic)
- **Progressive Display**: Watch chords generate one-by-one in real-time
- **Full-Song Mode**: Generate verse, chorus and bridge sections in one go
- **Editing**: Replace, add, remove and transpose chords; set each chord's length in beats
- **Continue with AI**: Let the model add 2, 4 or 8 more chords to any progression
- **Undo / Redo**: Every edit, generation and load can be undone (Ctrl+Z, Ctrl+Shift+Z)
- **AI Insights**: See which chords the model weighed for each step, with probabilities
- **Playback**: Sampled grand piano and synth presets; block chords, strumming or two arpeggio patterns; loop and tempo
- **Rhythm Section**: Drums, a root-note bass line and a metronome under the chords, switchable while playing
- **Voice Leading**: Each chord is played in the inversion closest to the one before it (can be turned off)

### 🎛️ Sampling Controls

- **Temperature Scaling**: Low adventure = conservative, high adventure = creative
- **Top-P (Nucleus) Sampling**: Dynamic probability-based chord selection
- **Repetition Penalty**: Hard ban on immediate chord repetition for variety

### 💾 Data Management

- **Auto-Save History**: Progressions automatically saved to browser storage
- **Favorites System**: Star your favorite progressions
- **Share Links**: Copy a link that reopens the exact progression, durations and octave
- **Export**: MIDI (with durations, tempo, playback style, bass and drums), a WAV recording of how it sounds, and a printable PDF
- **Library**: Famous progressions from well-known songs to start from
- **LocalStorage**: Everything stays on your device, and the current progression survives a reload

### 🎨 User Experience

- **Bold UI**: Golf Wang–inspired palette, chunky outlines and hard shadows
- **Keyboard Shortcuts**: Space to play/stop, L for the library, Esc to close
- **Responsive Design**: Works on desktop, tablet, and mobile
- **Real-time Feedback**: Toast notifications for all actions
- **Detected Key Display**: Automatic key detection for generated progressions

---

## 🛠️ Tech Stack

### Frontend
- **React 19** with Hooks
- **Vite 8** for development and builds
- **Zustand 5** for state management
- **Tailwind CSS 4** with a custom palette; Bagel Fat One and Gabarito fonts, self-hosted

### Machine Learning
- **TensorFlow.js 4.22**
- **2-layer LSTM model (v3)**, 256 units per layer, 888,363 parameters
- **Vocabulary**: 107 tokens (84 chords + 23 special tokens)
- **Input Sequence**: 6 tokens (genre, section, last 4 chords)
- **Special Tokens**: `<GENRE=...>`, `<SECTION=...>`, `<START>`, `<PAD>`, `<END>`
- Loaded on demand, so the page itself stays light

### Audio
- **Tone.js 15** for audio synthesis
- **Salamander Grand Piano samples** (bundled) plus synth presets
- **Real-time Playback**

---

## 🚀 Getting Started

### Prerequisites

- Node.js 20.19+ or 22.12+
- npm 10+
- Modern browser (Chrome, Firefox, Edge, Safari)

### Installation

```bash
# Clone repository
git clone https://github.com/bufyyy/chordai.git
cd chordai

# Install dependencies
cd client
npm install

# Start development server
npm run dev

# Open browser at http://localhost:3000
```

### Model Files

The model files are included in the repository:
- `client/public/model/web_model/model.json` - Model architecture
- `client/public/model/web_model/group1-shard1of1.bin` - Model weights (~3.4 MB)
- `client/public/model/mappings.json` - Token vocabulary

---

## 💡 Usage

### Basic Workflow

1. **Set Start Chord** (Optional)
   - Enter a chord like "C", "Am", "G7"
   - Leave empty for AI to pick based on adventure level

2. **Select Genre**
   - Choose from 13 available genres
   - Genre conditions the model's output style

3. **Adjust Adventure**
   - Safe (0%): Common, predictable progressions
   - Natural (50%): Balanced creativity
   - Experimental (100%): Wild, unusual choices

4. **Set Count**
   - Choose how many chords to generate (1-16)

5. **Generate**
   - Click "Generate Progression"
   - Watch chords appear progressively
   - See detected key automatically

6. **Edit, Save & Share**
   - Click a chord to swap it, use ± to change its length, transpose with the arrows
   - "Continue with AI" adds more chords; Ctrl+Z / Ctrl+Shift+Z undo and redo
   - Star to save as favorite; everything also lands in History
   - Copy a share link, or export MIDI / PDF

### Chord Notation

The model knows 12 roots × 7 qualities: major, `m`, `7`, `m7`, `maj7`, `dim`, `sus4`.
Roots are spelled `C C# D Eb E F F# G Ab A Bb B`; any other spelling you type
(`Db`, `G#m`, `a#7`) is respelled to the one the model knows. The octave setting is
the scientific octave of the root (octave 4 = middle C).

---

## 🏗️ Architecture

### Project Structure

```
chordai/
├── client/                    # React application
│   ├── public/
│   │   └── model/            # TensorFlow.js model files
│   │       ├── web_model/    # Model JSON + weights
│   │       └── mappings.json # Token vocabulary
│   └── src/
│       ├── components/       # React components
│       │   ├── InputForm.jsx          # Generation controls, song mode
│       │   ├── ProgressionDisplay.jsx # Chord cards, editing, insights, export
│       │   ├── ChordPlayer.jsx        # Playback and keyboard visualizer
│       │   ├── ModelLoader.jsx        # Model loading / error screen
│       │   └── …                      # Library, History, Settings, Tutorial
│       ├── services/
│       │   ├── modelService.js        # Inference, sampling, key detection
│       │   └── audioEngine.js         # Tone.js playback and MIDI export
│       ├── store/
│       │   └── useStore.js            # Zustand state (persisted session)
│       └── utils/
│           ├── storage.js             # History, favorites, settings
│           └── exportUtils.js         # Share links and PDF
├── client/e2e/               # Playwright smoke tests
└── docs/                     # Documentation
```

### Model Architecture

```
Input: [Genre, Section, Chord1, Chord2, Chord3, Chord4] (length 6)
         ↓
    Embedding (107 → 64)
         ↓
    LSTM (256 units, return_sequences=true)
         ↓
    Dropout (0.2)
         ↓
    LSTM (256 units)
         ↓
    Dropout (0.2)
         ↓
    Dense (107, softmax)
         ↓
Output: Probability distribution over 107 tokens
```

### Inference Flow

```
User Input → InputForm → modelService.predictNextChord()
                              ↓
                    1. Build token sequence
                    2. Run TensorFlow.js inference
                    3. Mask special tokens, ban the immediate repeat
                    4. Top-P sampling with temperature (from Adventure)
                    5. Decode token to chord name
                              ↓
                    ProgressionDisplay (formatted)
```

---

## 📊 Model Details

| Property | Value |
|----------|-------|
| Architecture | 2-layer LSTM (v3) |
| Total Parameters | 888,363 |
| Input Shape | [batch, 6] |
| Output Shape | [batch, 107] |
| Vocabulary Size | 107 tokens |
| Available Genres | 13 |
| Song Sections | 7 |
| Chords | 84 (12 roots × 7 qualities) |
| Model Size | ~3.4 MB |
| Perplexity / Top-1 / Top-5 | 10.06 / 30.1% / 73.4% |

Training details are in [docs/TRAINING.md](./docs/TRAINING.md).

### Special Tokens

| Token | ID | Purpose |
|-------|-----|---------|
| `<END>` | 0 | End of sequence |
| `<GENRE=...>` | 1-13 | Genre conditioning |
| `<PAD>` | 14 | Padding |
| `<SECTION=...>` | 15-21 | Song-section conditioning |
| `<START>` | 22 | Sequence start |

---

## 📄 License

MIT License - see [LICENSE](./LICENSE)

---

## 🙏 Acknowledgments

- **TensorFlow.js Team** - Client-side ML framework
- **Tone.js Team** - Web audio synthesis
- **React Team** - UI library
- **Vercel** - Hosting platform

---

## 📞 Contact

- GitHub: [@bufyyy](https://github.com/bufyyy)
- Email: bugrafiridinoglu@gmail.com
- Live App: [chordai.vercel.app](https://chordai.vercel.app)

---

<div align="center">

Made with ❤️ and 🎵

**If you found this useful, please give it a ⭐!**

</div>
