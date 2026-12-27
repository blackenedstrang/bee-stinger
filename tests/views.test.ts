import { describe, expect, it } from 'vitest';
import { freshSave, readSave } from '../src/core/save';
import { freshZoom, nextView, REACH, VIEWS, wheelPoints, wheelZoom, type Zoom } from '../src/core/views';
import { isTablet } from '../src/ui/tablet';

describe('the saved view', () => {
  it('starts with the eyes of the bee, also for old saves and strange values', () => {
    expect(freshSave().settings.view).toBe('eyes');
    for (const s of ['{}', '{"finished":3,"settings":{"look":1.5}}', '{"settings":{"view":"top"}}', '{"settings":{"view":2}}', '{"settings":{"view":null}}']) expect(readSave(s).settings.view).toBe('eyes');
  });
  it('comes back after a restart', () => {
    for (const view of VIEWS) expect(readSave(JSON.stringify({ ...freshSave(), settings: { ...freshSave().settings, view } })).settings.view).toBe(view);
  });
  it('goes through all views and starts again', () => {
    expect([nextView('eyes'), nextView('behind'), nextView('side')]).toEqual(['behind', 'side', 'eyes']);
  });
});

describe('the wheel', () => {
  const turn = (z: Zoom, points: number, times = 1) => { for (let k = 0; k < times; k++) z = wheelZoom(z, points); return z; };
  it('goes out of the eyes to the view from behind, and not farther than the limit', () => {
    let z = turn(freshZoom('eyes'), 100);
    expect(z).toMatchObject({ view: 'behind', behind: REACH.behind.min });
    z = turn(z, 100, 40);
    expect(z).toMatchObject({ view: 'behind', behind: REACH.behind.max });
  });
  it('all the way in ends in the eyes, from behind and from the side', () => {
    for (const v of ['behind', 'side'] as const) {
      expect(turn(freshZoom(v), -100).view).toBe(v);
      expect(turn(freshZoom(v), -100, 12).view).toBe('eyes');
    }
  });
  it('ignores a small touch, and adds up the small steps of a trackpad', () => {
    expect(turn(freshZoom('eyes'), 10).view).toBe('eyes');
    expect(turn(freshZoom('eyes'), -100, 5).view).toBe('eyes');
    expect(turn(freshZoom('eyes'), 10, 8).view).toBe('behind');
  });
  it('counts lines and pages like points, and cuts wild values', () => {
    expect([wheelPoints(100, 0), wheelPoints(3, 1), wheelPoints(1, 2), wheelPoints(-9000, 0)]).toEqual([100, 99, 300, -300]);
  });
});

it('knows an iPad that says it is a Mac', () => {
  const mac = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)';
  expect([isTablet({ userAgent: mac, maxTouchPoints: 5 }), isTablet({ userAgent: mac, maxTouchPoints: 0 }), isTablet({ userAgent: 'Windows NT 10.0', maxTouchPoints: 10 })]).toEqual([true, false, false]);
});
