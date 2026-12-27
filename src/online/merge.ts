/**
 * The progress as the server stores it, and the rule that brings two copies of it together.
 * The game and the server share this file, so both always come to the same result.
 */
import { LEVEL_COUNT, LOOK_SPEEDS, type SaveData, type Settings } from '../core/save';
import { isMode } from './score';

/** The save without the view: an iPad and a PC of the same player can need different views, so each device keeps its own. */
type Shared = Omit<SaveData, 'v' | 'settings'> & { settings: Omit<Settings, 'view'> };

export interface CloudSave extends Shared {
  /**
   * How many times the player deleted the progress. A copy with a higher number wins as a whole,
   * so an old copy on another device or on the server cannot bring deleted progress back.
   */
  gen: number;
  /** When honey, difficulty, or settings changed the last time, in milliseconds. The newer side wins. 0 is "never". */
  at: number;
}

/** The highest record that src/core/save.ts reads. */
const BEST_MOST = 1e9;
const whole = (v: unknown, hi: number): v is number => Number.isInteger(v) && (v as number) >= 0 && (v as number) <= hi;
const flag = (v: unknown): v is boolean => typeof v === 'boolean';
const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/** Takes only the known fields, always in the same order, so two equal copies give the same text. */
export function toCloud(s: Shared, gen: number, at: number): CloudSave {
  const { blood, music, sound, captions, look, swapY } = s.settings;
  return {
    finished: s.finished, openAll: s.openAll, honey: Math.round(s.honey), mode: s.mode, endlessBest: s.endlessBest,
    settings: { blood, music, sound, captions, look, swapY }, gen, at,
  };
}

/** Checks each field of a copy that came over the network. One wrong field refuses the whole copy. */
export function checkCloud(v: unknown): CloudSave | null {
  if (!isObject(v) || !isObject(v.settings)) return null;
  const s = v.settings;
  const good = whole(v.finished, LEVEL_COUNT) && flag(v.openAll) && whole(v.honey, 100) && isMode(v.mode) && whole(v.endlessBest, BEST_MOST)
    && whole(v.gen, 1e6) && whole(v.at, 1e14)
    && flag(s.blood) && flag(s.music) && flag(s.sound) && flag(s.captions) && flag(s.swapY) && LOOK_SPEEDS.some((k) => k === s.look);
  return good ? toCloud(v as unknown as CloudSave, v.gen as number, v.at as number) : null;
}

export const sameCloud = (a: CloudSave, b: CloudSave): boolean => JSON.stringify(a) === JSON.stringify(b);

export function merge(a: CloudSave, b: CloudSave): CloudSave {
  if (a.gen !== b.gen) {
    // The progress was deleted on one side. That side wins, but the settings still come from the newer one.
    const [won, lost] = a.gen > b.gen ? [a, b] : [b, a];
    const { mode, settings } = lost.at > won.at ? lost : won;
    return toCloud({ ...won, mode, settings }, won.gen, Math.max(won.at, lost.at));
  }
  const newer = b.at > a.at ? b : a;
  return toCloud({
    ...newer,
    finished: Math.max(a.finished, b.finished),
    openAll: a.openAll || b.openAll,
    endlessBest: Math.max(a.endlessBest, b.endlessBest),
  }, a.gen, newer.at);
}

/**
 * A device joins a player with a recovery code. Both sides keep their best progress: how often this device deleted
 * its own progress before says nothing about the player that it joins. Honey, difficulty, and settings come from the player.
 */
export const join = (player: CloudSave, device: CloudSave): CloudSave => merge(player, { ...device, gen: player.gen, at: 0 });

/** True if a player would miss this progress. Settings alone are not progress. */
export const hasProgress = (s: Pick<SaveData, 'finished' | 'endlessBest'>): boolean => s.finished > 0 || s.endlessBest > 0;
