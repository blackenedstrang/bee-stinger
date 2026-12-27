/** The painted land under the level buttons, in a 1000 x 640 frame. It reaches far outside, so any screen is filled. */
const O = 'stroke="#3b2314" stroke-width="5" stroke-linejoin="round" stroke-linecap="round"';

/** Centres of the level buttons in the same frame. Index 0 is level 1. */
export const SPOTS: readonly (readonly [number, number])[] = [
  [92, 548], [222, 462], [322, 556], [432, 438], [545, 535], [668, 560], [768, 438], [830, 214], [532, 180],
];
export const ENDLESS_SPOT: readonly [number, number] = [190, 190];

const tree = (x: number, y: number, s: number, c: string) =>
  `<g transform="translate(${x} ${y}) scale(${s})"><rect x="-8" y="30" width="16" height="30" fill="#8a5a2b" ${O}/><path d="M0 -62 L34 -10 H18 L44 36 H-44 L-18 -10 H-34Z" fill="${c}" ${O}/></g>`;

const hive = (x: number, y: number, s: number) =>
  `<g transform="translate(${x} ${y}) scale(${s})"><path d="M-70 45 C-78 -5 -45 -75 0 -75 C45 -75 78 -5 70 45 Z" fill="#f7b824" ${O}/>` +
  `<path d="M-66 10 Q0 30 66 10 M-55 -25 Q0 -8 55 -25 M-35 -55 Q0 -42 35 -55" fill="none" stroke="#c47a0e" stroke-width="7" stroke-linecap="round"/>` +
  `<ellipse cy="36" rx="18" ry="16" fill="#5a3410" ${O}/></g>`;

const star = (x: number, y: number, r: number) => `<circle cx="${x}" cy="${y}" r="${r}" fill="#fff6c8"/>`;

export function mapSvg(): string {
  const path = SPOTS.map(([x, y], i) => {
    if (i === 0) return `M${x} ${y}`;
    const [px, py] = SPOTS[i - 1];
    const bend = i % 2 ? -38 : 38;
    return `Q${(x + px) / 2 + (i === 7 ? 90 : 0)} ${(y + py) / 2 + bend} ${x} ${y}`;
  }).join(' ');
  const stars = [[560, 40], [640, 110], [690, 30], [950, 60], [930, 300], [720, 270], [610, 260], [1060, 150], [480, 40], [990, 220]]
    .map(([x, y], i) => star(x, y, 2 + (i % 3))).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1000 640" overflow="visible" aria-hidden="true">
<defs><linearGradient id="map-sky" x1="0" y1="1" x2="1" y2="0"><stop offset="0.3" stop-color="#bfe9ff"/><stop offset="0.55" stop-color="#8fb6ee"/><stop offset="0.8" stop-color="#3b3a7a"/><stop offset="1" stop-color="#1d1b4a"/></linearGradient></defs>
<rect x="-800" y="-800" width="2600" height="2240" fill="url(#map-sky)"/>${stars}
<g fill="#fff" opacity="0.85"><path d="M330 110 q10 -30 42 -20 q22 -32 54 -4 q34 -6 30 24 z"/><path d="M20 70 q8 -24 34 -16 q18 -26 44 -3 q28 -5 25 19 z"/></g>
<circle cx="838" cy="196" r="128" fill="#dfe3ee" ${O}/>
<g fill="#b8bfd4"><circle cx="775" cy="150" r="24"/><circle cx="905" cy="175" r="17"/><circle cx="880" cy="270" r="28"/><circle cx="790" cy="262" r="12"/><circle cx="865" cy="110" r="11"/></g>
<path d="M-800 430 C-200 390 60 340 260 350 C420 355 500 430 640 420 C800 405 900 360 1800 390 V1500 H-800Z" fill="#8fd05a" ${O}/>
<path d="M470 640 C480 430 540 345 660 345 C800 345 850 440 900 520 C940 585 1100 560 1800 540 V1500 H470Z" fill="#5a4a8c" ${O}/>
<path d="M590 640 C595 565 625 505 678 505 C732 505 760 570 764 640Z" fill="#2c2152" ${O}/>
<g fill="#7fe3ff" ${O}><path d="M845 590 l16 -46 l16 46z"/><path d="M878 600 l12 -30 l12 30z"/><path d="M500 610 l13 -36 l13 36z"/></g>
<path d="M-800 600 C-100 570 200 640 440 612 C540 612 600 650 660 720 L700 1500 H-800Z" fill="#6fbc45" ${O}/>
${tree(195, 375, 1, '#3f9b46')}${tree(262, 360, 0.75, '#54ad4c')}${tree(375, 372, 1.05, '#2f8a47')}${tree(470, 368, 0.7, '#54ad4c')}${tree(150, 565, 0.6, '#3f9b46')}${tree(432, 565, 0.85, '#3f9b46')}${tree(30, 420, 0.8, '#2f8a47')}${tree(985, 430, 0.9, '#3a3470')}
${hive(70, 520, 1.05)}${hive(522, 142, 1.1)}
<path d="${path}" fill="none" stroke="#3b2314" stroke-width="22" stroke-linecap="round"/>
<path d="${path}" fill="none" stroke="#ffe08a" stroke-width="13" stroke-linecap="round"/>
<path d="${path}" fill="none" stroke="#c98a1b" stroke-width="4" stroke-linecap="round" stroke-dasharray="2 18"/>
</svg>`;
}
