# Training: model v3

The model in `client/public/model/` is ChordAI v3. This page records how it was
trained. The numbers come from the training run (see `CHANGELOG.md`, 2026-06-17)
and from the exported `model.json`.

> **The v3 training code is not in this repository.** The scripts it refers to
> (`preprocess_data.py`, `generate.py`) and the training notebook live outside it.
> The `model-training/` pipeline in git history (removed in `9c31427`) trained the
> old v1 model and cannot reproduce v3. Add the v3 scripts under `training/` to
> make the model reproducible.

## Data

- **Source:** Chordonomicon v2 (600,000+ songs with chords, genre and section labels).
- **Processing:** chords normalized to 12 roots × 7 qualities, songs split by section,
  repeated loops removed, every song transposed into all 12 keys.
- **Size:** 211M training samples.
- **Split:** 90/10 train/validation, by song (no song appears in both).

## Vocabulary (107 tokens, `mappings.json`)

| Tokens | Count | IDs |
|---|---|---|
| `<END>` | 1 | 0 |
| `<GENRE=…>`: classical, disco, electronic, funk, hip hop, jazz, latin, metal, pop, punk, reggae, rock, soul | 13 | 1–13 |
| `<PAD>` | 1 | 14 |
| `<SECTION=…>`: any, bridge, chorus, intro, other, outro, verse | 7 | 15–21 |
| `<START>` | 1 | 22 |
| Chords: roots `C C# D Eb E F F# G Ab A Bb B` × qualities `'' m 7 m7 maj7 dim sus4` | 84 | 23–106 |

## Sequence format

A training sequence is `['<START>', chord1, chord2, …]`. Each example's input is
`[genre, section, t1, t2, t3, t4]`, the last four tokens before the target, left-padded
with `<PAD>`. The target is the next token. The browser builds its input the same way
(`modelService.predictNextChord`), including the `<START>` token while fewer than four
chords exist.

## Architecture

```
Input [6] → Embedding(107 → 64) → LSTM(256, return_sequences) → Dropout(0.2)
          → LSTM(256) → Dropout(0.2) → Dense(107, softmax)
```

888,363 parameters, 3.4 MB of float32 weights.

## Training setup

- 50 epochs, Adam, cosine-decay learning rate 1e-3 → 0, gradient clipping (clipnorm 1.0)
- Label smoothing 0.01
- Exported to the TensorFlow.js Layers format (`model.json` + one weight shard)

## Results (validation)

| Metric | Value |
|---|---|
| Perplexity | 10.06 (random baseline: 107) |
| Top-1 accuracy | 30.1% |
| Top-3 accuracy | 59.6% |
| Top-5 accuracy | 73.4% |

## Sampling in the browser

1. Special tokens get probability 0, so only chords come out.
2. The previous chord gets probability 0 (no immediate repeats).
3. Temperature = 0.2 + adventure / 100, then nucleus (top-p 0.9) sampling.
