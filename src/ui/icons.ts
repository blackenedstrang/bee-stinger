/** Pictures that only the HTML layer needs. The same dark outline as the other pictures. */
const O = 'stroke="#3b2314" stroke-width="4" stroke-linejoin="round" stroke-linecap="round"';
const svg = (body: string) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">${body}</svg>`;

const box = (x: number, y: number, s: number) =>
  `<g transform="translate(${x} ${y}) scale(${s})"><rect x="0" y="0" width="30" height="30" rx="3" fill="#c98a45" ${O}/>` +
  `<path d="M4 4 L26 26 M26 4 L4 26" fill="none" stroke="#8a5a2b" stroke-width="4" stroke-linecap="round"/></g>`;

export const ICONS: Record<string, string> = {
  // Two little hands around a box.
  ui_grab: svg(`${box(17, 17, 1)}<path d="M14 20 C4 22 2 36 8 44 C11 50 17 52 22 50 L20 42 C15 42 14 38 15 34 L20 32 Z" fill="#ffd34d" ${O}/>` +
    `<path d="M50 20 C60 22 62 36 56 44 C53 50 47 52 42 50 L44 42 C49 42 50 38 49 34 L44 32 Z" fill="#ffd34d" ${O}/>`),
  // A camera with a bee on its lens.
  ui_view: svg(`<path d="M8 20 H20 L24 12 H40 L44 20 H56 V52 H8 Z" fill="#fff6da" ${O}/><circle cx="32" cy="35" r="13" fill="#ffc52e" ${O}/>` +
    `<path d="M27 24 V46 M36 23 V47" fill="none" stroke="#3b2314" stroke-width="5"/><circle cx="50" cy="26" r="2.5" fill="#ff5a45"/>`),
  // The box flies away.
  ui_throw: svg(`${box(29, 7, 0.95)}<path d="M6 58 C10 40 18 30 28 26 M14 60 C18 48 24 42 33 39 M4 44 C6 34 10 28 16 22" fill="none" ${O}/>`),
  // A paw with a heart.
  ui_friend: svg(`<path d="M32 58 C12 46 8 34 15 27 C21 21 29 24 32 31 C35 24 43 21 49 27 C56 34 52 46 32 58 Z" fill="#ff5f7a" ${O}/><ellipse cx="14" cy="17" rx="5" ry="7" fill="#ffd34d" ${O}/><ellipse cx="32" cy="11" rx="5.5" ry="7.5" fill="#ffd34d" ${O}/><ellipse cx="50" cy="17" rx="5" ry="7" fill="#ffd34d" ${O}/>`),
  ui_switch: svg(`<path d="M32 40 L45 14" fill="none" stroke="#3b2314" stroke-width="10" stroke-linecap="round"/><path d="M32 40 L45 14" fill="none" stroke="#d9d4e8" stroke-width="4" stroke-linecap="round"/>` +
    `<circle cx="47" cy="12" r="9" fill="#ff5a45" ${O}/><path d="M8 54 C8 40 16 34 32 34 C48 34 56 40 56 54 Z" fill="#8d86a8" ${O}/>`),
  ui_pot: svg(`<path d="M16 16 H48 L46 22 C56 28 58 44 50 54 C44 60 20 60 14 54 C6 44 8 28 18 22 Z" fill="#c96f3b" ${O}/>` +
    `<path d="M14 14 C20 6 44 6 50 14 C52 20 46 18 44 22 C42 28 37 26 37 20 C31 24 28 18 24 20 C22 26 18 24 18 19 C14 21 12 17 14 14Z" fill="#ffc52e" ${O}/>` +
    `<ellipse cx="32" cy="40" rx="11" ry="9" fill="#ffe27a" ${O}/>`),
  ui_dice: svg(`<g transform="rotate(-10 32 32)"><rect x="9" y="9" width="46" height="46" rx="11" fill="#fff" ${O}/>` +
    `${[[21, 21], [43, 21], [32, 32], [21, 43], [43, 43]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="5" fill="#e4472f"/>`).join('')}</g>`),
  ui_hive: svg(`<path d="M10 54 C8 28 20 8 32 8 C44 8 56 28 54 54 Z" fill="#f7b824" ${O}/><path d="M13 36 Q32 44 51 36 M17 23 Q32 30 47 23" fill="none" stroke="#c47a0e" stroke-width="4" stroke-linecap="round"/>` +
    `<ellipse cx="32" cy="48" rx="8" ry="7" fill="#5a3410" ${O}/>`),
  // An eraser and a bin.
  ui_eraser: svg(`<g transform="rotate(-38 32 32)"><rect x="8" y="20" width="48" height="24" rx="6" fill="#ff8fb4" ${O}/><path d="M32 20 H50 C54 20 56 22 56 26 V38 C56 42 54 44 50 44 H32 Z" fill="#8fd0ff" ${O}/></g>`),
  ui_bin: svg(`<path d="M14 20 H50 L46 57 H18 Z" fill="#ff8a70" ${O}/><path d="M9 18 H55 M25 17 V10 H39 V17" fill="none" ${O}/><path d="M26 29 L27 48 M38 29 L37 48" fill="none" ${O}/>`),
};
