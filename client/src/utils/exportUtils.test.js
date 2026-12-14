import { describe, it, expect, beforeEach } from 'vitest';
import { generateShareUrl, decodeProgressionFromUrl } from './exportUtils';

describe('exportUtils', () => {
  describe('generateShareUrl', () => {
    beforeEach(() => {
      // Mock window.location
      delete window.location;
      window.location = { origin: 'https://chordai.vercel.app' };
    });

    it('should generate encoded share URL', () => {
      const progression = {
        chords: ['C', 'G', 'Am', 'F'],
        metadata: { genre: 'pop' },
      };

      const url = generateShareUrl(progression);

      expect(url).toContain('https://chordai.vercel.app?p=');
      expect(url.length).toBeGreaterThan(30);
    });

    it('should handle encoding errors gracefully', () => {
      // Override btoa to simulate encoding failure
      const originalBtoa = global.btoa;
      global.btoa = () => { throw new Error('encoding failed'); };

      const progression = {
        chords: ['C'],
        metadata: { genre: 'pop' },
      };

      const url = generateShareUrl(progression);
      expect(url).toBeNull();

      global.btoa = originalBtoa;
    });
  });

  describe('decodeProgressionFromUrl', () => {
    beforeEach(() => {
      // Mock window.location.search
      delete window.location;
      window.location = { search: '' };
    });

    it('should decode progression from URL parameter', () => {
      const original = {
        c: ['C', 'G', 'Am', 'F'],
        g: 'pop',
      };

      const encoded = btoa(JSON.stringify(original));
      window.location.search = `?p=${encoded}`;

      const result = decodeProgressionFromUrl();

      expect(result).not.toBeNull();
      expect(result.chords).toEqual(['C', 'G', 'Am', 'F']);
      expect(result.metadata.genre).toBe('pop');
      expect(result.metadata.source).toBe('shared_url');
    });

    it('should round-trip chords, durations, genre and octave through a share URL', () => {
      window.location = { origin: 'https://chordai.vercel.app', search: '' };
      const url = generateShareUrl({
        chords: ['C#m7', 'Ab', 'Ebmaj7'],
        durations: [2, 4, 8],
        metadata: { genre: 'hip hop', octave: 3 },
      });
      window.location.search = url.slice(url.indexOf('?'));

      const result = decodeProgressionFromUrl();

      expect(result.chords).toEqual(['C#m7', 'Ab', 'Ebmaj7']);
      expect(result.durations).toEqual([2, 4, 8]);
      expect(result.metadata.genre).toBe('hip hop');
      expect(result.metadata.octave).toBe(3);
    });

    it('should return null when no parameter present', () => {
      window.location.search = '';

      const result = decodeProgressionFromUrl();

      expect(result).toBeNull();
    });

    it('should return null on invalid encoded data', () => {
      window.location.search = '?p=invalid_base64';

      const result = decodeProgressionFromUrl();

      expect(result).toBeNull();
    });
  });
});
