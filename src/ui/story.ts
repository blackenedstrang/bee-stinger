/** A short story scene: pictures, caption and voice for each line. A tap goes on. */
import { ART } from '../art';
import { audio } from '../audio';
import { LINES } from '../audio/lines';
import { flyingBee, h, pic } from './dom';
import { pageMs, STORY_MAX_MS } from './logic';
import type { StoryPage } from './index';

export interface StoryRun {
  done: Promise<void>;
  next(): void;
  cancel(): void;
}

function picture(key: string, i: number, count: number): HTMLElement {
  const art = ART[key];
  const inner = key.startsWith('bee_') ? flyingBee(key, 'actor-art') : pic(key, 'actor-art');
  const actor = h('div', `actor from-${i % 2 ? 'right' : count === 1 ? 'below' : 'left'}`, h('div', 'float', inner));
  // Big scene pictures keep their size. Characters are drawn larger.
  const zoom = key.startsWith('story_') ? 1.15 : 2.7;
  actor.style.setProperty('--w', String((art?.w ?? 100) * zoom));
  actor.style.setProperty('--ratio', String((art?.w ?? 1) / (art?.h ?? 1)));
  actor.style.setProperty('--n', String(count));
  actor.style.setProperty('--i', String(i));
  return actor;
}

/** `paused` stops the clock, for example while the iPad is upright or the page is hidden. */
export function runStory(host: HTMLElement, pages: StoryPage[], paused: () => boolean): StoryRun {
  let finish!: () => void;
  const done = new Promise<void>((r) => { finish = r; });
  const scene = h('div', 'scene');
  const text = h('p', 'line');
  const dots = h('div', 'dots', ...pages.map(() => h('i')));
  const el = h('section', 'page story',
    h('div', 'twinkles'), scene,
    h('div', 'tale', pic('bgbee1', 'teller'), text),
    dots, h('div', 'hint', 'Tap to go on'));
  el.dataset.testid = 'story';
  host.append(el);

  let index = -1;
  let total = 0;
  let onPage = 0;
  let length = 0;
  let held = false;
  let over = false;
  let timer = 0;

  function end(): void {
    if (over) return;
    over = true;
    clearInterval(timer);
    audio.stopVoice();
    el.remove();
    finish();
  }

  function next(): void {
    if (over) return;
    audio.stopVoice();
    if (++index >= pages.length || total >= STORY_MAX_MS) return end();
    const page = pages[index];
    const words = LINES[page.line] ?? '';
    scene.replaceChildren(...page.art.map((k, i) => picture(k, i, page.art.length)));
    text.textContent = words;
    text.parentElement!.hidden = !words;
    [...dots.children].forEach((d, i) => d.classList.toggle('on', i === index));
    onPage = 0;
    length = pageMs(audio.voice(page.line), words, STORY_MAX_MS - total, pages.length - index);
  }

  timer = window.setInterval(() => {
    if (paused()) {
      if (!held) audio.stopVoice();
      held = true;
      return;
    }
    if (held) {
      held = false;
      audio.voice(pages[index].line);
      onPage = 0;
    }
    onPage += 100;
    total += 100;
    if (total >= STORY_MAX_MS) end();
    else if (onPage >= length) next();
  }, 100);

  // A very fast double tap must not eat a page.
  el.addEventListener('pointerup', () => { if (onPage >= 300) next(); });
  next();
  return { done, next, cancel: end };
}
