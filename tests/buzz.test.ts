import { describe, expect, it } from 'vitest';
import { buzzes, buzzSound } from '../src/audio/buzz';
import { LINES } from '../src/audio/lines';

describe('buzz language', () => {
  it('gives every line a short sound that is not silent and not too loud', () => {
    for (const [id, text] of Object.entries(LINES)) {
      const s = buzzSound(text, 22050);
      expect(s.length / 22050, id).toBeGreaterThan(0.4);
      expect(s.length / 22050, id).toBeLessThan(5);
      expect(s.every((v) => Number.isFinite(v) && Math.abs(v) <= 0.71), id).toBe(true);
      expect(s.some((v) => Math.abs(v) > 0.5), id).toBe(true);
    }
  });
  it('goes up at the end of a question', () => {
    const q = buzzes('Where is the king?').list, s = buzzes('Where is the king.').list;
    expect(q.at(-1)!.step).toBeGreaterThan(s.at(-1)!.step);
  });
});
