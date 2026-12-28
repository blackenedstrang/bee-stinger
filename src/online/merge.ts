/**
 * The progress as the server stores it, and the rule that brings two copies of it together.
 * The game and the server share this file, so both always come to the same result.
 */
import { HAT_MOST, LEVEL_COUNT, LOOK_SPEEDS, readHats, type SaveData, type Settings } from '../core/save';
import { isMode } from './score';

/** The save without the view: an iPad and a PC of the same player can need different views, so each device keeps its own. */
interface Shared extends Omit<SaveData, 'v' | 'began' | 'hats' | 'hat' | 'settings'> {
  settings: Omit<Settings, 'view'>;
  /** Both are missing in a copy of version 2.2 and older, which knows no hats. "Missing" means "unknown", and not "no hats". */
  hats?: number[];
  hat?: number;
}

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
    settings: { blood, music, sound, captions, look, swapY }, ...(s.hats ? { hats: readHats(s.hats), hat: s.hat ?? 0 } : {}), gen, at,
  };
}

/** Checks each field of a copy that came over the network. One wrong field refuses the whole copy. */
export function checkCloud(v: unknown): CloudSave | null {
  if (!isObject(v) || !isObject(v.settings)) return null;
  const s = v.settings;
  const good = whole(v.finished, LEVEL_COUNT) && flag(v.openAll) && whole(v.honey, 100) && isMode(v.mode) && whole(v.endlessBest, BEST_MOST)
    && whole(v.gen, 1e6) && whole(v.at, 1e14)
    && flag(s.blood) && flag(s.music) && flag(s.sound) && flag(s.captions) && flag(s.swapY) && LOOK_SPEEDS.some((k) => k === s.look) && goodHats(v);
  return good ? toCloud(v as unknown as CloudSave, v.gen as number, v.at as number) : null;
}

/** A copy without hats is a good copy. A copy with hats must have good ones, and the chosen one is one of them. */
function goodHats({ hats, hat }: Record<string, unknown>): boolean {
  if (hats === undefined && hat === undefined) return true;
  return Array.isArray(hats) && hats.length <= HAT_MOST && readHats(hats).length === hats.length && (hat === 0 || hats.includes(hat));
}

export const sameCloud = (a: CloudSave, b: CloudSave): boolean => JSON.stringify(a) === JSON.stringify(b);

export function merge(a: CloudSave, b: CloudSave): CloudSave {
  if (a.gen !== b.gen) {
    // The progress was deleted on one side. That side wins, but the settings still come from the newer one.
    const [won, lost] = a.gen > b.gen ? [a, b] : [b, a];
    const { mode, settings } = lost.at > won.at ? lost : won;
    // The hats go away with the progress, also if an old version without hats deleted it.
    const hats = won.hats ?? (lost.hats && []);
    return toCloud({ ...won, mode, settings, hats, hat: won.hat }, won.gen, Math.max(won.at, lost.at));
  }
  const newer = b.at > a.at ? b : a, older = newer === a ? b : a;
  // All hats of both sides. A side that has no hat at all did not choose one.
  const hats = a.hats || b.hats ? readHats([...(a.hats ?? []), ...(b.hats ?? [])]) : undefined, hat = newer.hats?.length ? newer.hat : older.hat;
  return toCloud({
    ...newer,
    finished: Math.max(a.finished, b.finished),
    openAll: a.openAll || b.openAll,
    endlessBest: Math.max(a.endlessBest, b.endlessBest),
    hats, hat,
  }, a.gen, newer.at);
}

/**
 * A device joins a player with a recovery code. Both sides keep their best progress: how often this device deleted
 * its own progress before says nothing about the player that it joins. Honey, difficulty, settings, and the chosen hat come from the player.
 */
export const join = (player: CloudSave, device: CloudSave): CloudSave => merge(player, { ...device, gen: player.gen, at: 0 });

/** True if a player would miss this progress. Settings alone are not progress. */
export const hasProgress = (s: Pick<CloudSave, 'finished' | 'endlessBest' | 'hats'>): boolean => s.finished > 0 || s.endlessBest > 0 || !!s.hats?.length;
