/**
 * The word lists of the player names, for example "Brave Honey Bee". The game and the server share them.
 * There is no free text, so nobody can publish a real name or a bad word.
 * Every combination must be harmless for children, so keep out words with a second meaning.
 * Only add words at the end of a list: a device with an older version of the game sends the place of a word, not the word.
 */
export const NAME_LISTS = [
  ['Brave', 'Happy', 'Sunny', 'Clever', 'Quick', 'Gentle', 'Jolly', 'Lucky', 'Shiny', 'Mighty', 'Funny', 'Cozy', 'Merry', 'Magic', 'Kind', 'Super'],
  ['Honey', 'Flower', 'Clover', 'Cloud', 'Star', 'River', 'Forest', 'Meadow', 'Berry', 'Maple', 'Rainbow', 'Apple', 'Pebble', 'Sky', 'Daisy', 'Breeze'],
  ['Bee', 'Bumblebee', 'Ladybug', 'Butterfly', 'Firefly', 'Dragonfly', 'Beetle', 'Cricket', 'Grasshopper', 'Snail', 'Ant', 'Caterpillar'],
] as const;

/** One place in each of the three lists. */
export type BeeName = [number, number, number];

export const isName = (v: unknown): v is BeeName =>
  Array.isArray(v) && v.length === 3 && v.every((n, i) => Number.isInteger(n) && (n as number) >= 0 && (n as number) < NAME_LISTS[i]!.length);

export const nameText = (n: BeeName): string => n.map((k, i) => NAME_LISTS[i]![k]).join(' ');

/** The other way: "Brave Honey Bee" to [0, 0, 0]. Null if a word is not in the lists. */
export function readName(text: unknown): BeeName | null {
  if (typeof text !== 'string') return null;
  const n = text.split(' ').map((w, i) => (NAME_LISTS[i] as readonly string[] | undefined)?.indexOf(w) ?? -1);
  return isName(n) ? n : null;
}

export const randomName = (random: () => number = Math.random): BeeName => NAME_LISTS.map((l) => Math.floor(random() * l.length)) as BeeName;
