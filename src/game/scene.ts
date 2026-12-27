import Phaser from 'phaser';
import { VIEW_HEIGHT } from '../core/tuning';
import { Level, type Host, type Run } from './level';
import { drawTextures } from './textures';

/** The one Phaser scene. It only creates the level and passes the frame time on. */
export class PlayScene extends Phaser.Scene {
  level: Level | null = null;
  constructor() { super('play'); }
  create(data: { run?: Run; host?: Host }): void {
    this.level = data.run && data.host ? new Level(this, data.run, data.host) : null;
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => { this.level = null; });
  }
  override update(_t: number, delta: number): void { this.level?.frame(delta); }
}

export class GameHost {
  private game: Phaser.Game;
  private constructor(game: Phaser.Game) { this.game = game; }

  static async create(parent: HTMLElement, onProgress: (p: number) => void): Promise<GameHost> {
    const game = await new Promise<Phaser.Game>((resolve) => {
      const g = new Phaser.Game({
        type: Phaser.WEBGL,
        parent,
        backgroundColor: '#2a1a3e',
        // The view is 640 world pixels high. The canvas has two pixels for each of them.
        scale: { mode: Phaser.Scale.EXPAND, autoCenter: Phaser.Scale.CENTER_BOTH, width: 1536, height: VIEW_HEIGHT * 2 },
        // Without smoothStep false, the game runs in slow motion at 30 frames each second.
        fps: { smoothStep: false },
        audio: { noAudio: true },
        input: { keyboard: false, mouse: false, touch: false, gamepad: false },
        physics: { default: 'arcade', arcade: { gravity: { x: 0, y: 0 }, fps: 60, fixedStep: true, customUpdate: true } },
        render: { antialias: true, powerPreference: 'high-performance' },
        banner: false,
        callbacks: { postBoot: () => resolve(g) },
      });
    });
    await drawTextures(game.textures, onProgress);
    game.scene.add('play', PlayScene, false);
    return new GameHost(game);
  }

  start(run: Run, host: Host): void {
    this.game.scene.stop('play');
    this.game.scene.start('play', { run, host });
  }
  stop(): void { this.game.scene.stop('play'); }
  get level(): Level | null { return (this.game.scene.getScene('play') as PlayScene | null)?.level ?? null; }
  set paused(v: boolean) { const l = this.level; if (l) l.paused = v; }
}
