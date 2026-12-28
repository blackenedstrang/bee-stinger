import { describe, expect, it } from 'vitest';
import { BUTTONS, WHEEL, wheelAt, wheelPush } from '../src/ui/logic';

describe('the wheel of honey shapes', () => {
  it('a thumb that slides to a picture chooses it, also a little beside it', () => {
    for (const p of WHEEL.places) for (const [dx, dy] of [[0, 0], [14, 0], [-14, 0], [0, 14], [0, -14]] as const) expect(wheelAt(p.x + dx, p.y + dy)).toBe(p.kind);
  });
  it('a caught mouse that moves far to one side can choose another picture with a short move', () => {
    const far = wheelPush(-900, 60), back = wheelPush(far.x + 70, far.y - 170);
    expect([wheelAt(far.x, far.y), wheelAt(back.x, back.y)]).toEqual(['wall', 'step']);
    expect(wheelPush(0, 0)).toEqual({ x: 0, y: 0 });
  });
  it('the middle, and the side without pictures, choose nothing', () => {
    expect(wheelAt(0, 0)).toBe(null);
    expect(wheelAt(20, -20)).toBe(null);
    expect(wheelAt(90, 90)).toBe(null);
  });
  it('the pictures do not lie on each other, and the wheel fits on the screen around the Honey button', () => {
    for (const a of WHEEL.places) for (const b of WHEEL.places) if (a !== b) expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThan(WHEEL.size);
    const { right, bottom } = BUTTONS.find((b) => b.key === 'honey')!;
    for (const p of WHEEL.places) { expect(right - p.x).toBeGreaterThan(WHEEL.size / 2); expect(bottom - p.y).toBeGreaterThan(WHEEL.size / 2); }
  });
});
