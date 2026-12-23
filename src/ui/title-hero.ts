// Title の一枚絵の持ち主（v0.13.3）: 選んだ任務の絵を画面いっぱいに敷き、替えた時は数コマに分けて描き、描けたら上に重ねて薄くから濃くする。絵はゆっくり動き、灯りは明滅し、探照灯は振れる。
// 物は作る時の 2 組（前と今）だけで、update は位置・倍率・濃さ・角を書くだけ（確保なし。§7）。
import Phaser from 'phaser';
import { ensureBeamTexture, ensureScrimTexture, dropHeroTextures, heroJob, heroKeys, POSTER_BEAM_H, POSTER_BEAM_W, runHeroJob, type HeroJob } from '../assets/poster-art';
import { GAME_HEIGHT, GAME_WIDTH } from '../config/game-config';
import { POSTERS } from '../config/title-poster-config';
import type { PosterBeam } from '../config/title-poster-types';
import {
  TITLE_ART_NAME, TITLE_HERO_FADE_MS, TITLE_HERO_GLOW_A, TITLE_HERO_GLOW_AMP, TITLE_HERO_PAN_PX, TITLE_HERO_PAN_S, TITLE_HERO_ZOOM, TITLE_HERO_ZOOM_AMP, TITLE_HERO_ZOOM_S,
} from '../config/title-layout-config';
import { POSTER_H, POSTER_W } from '../assets/poster-scene';

const BEAMS = 2;
const TAU = Math.PI * 2;

interface Layer {
  id: string;
  base: Phaser.GameObjects.Image;
  glow: Phaser.GameObjects.Image;
  beams: Phaser.GameObjects.Image[];
  spec: readonly PosterBeam[];
  a: number;
}

export class TitleHero {
  private layers: [Layer, Layer];
  private front = 0;
  private t = 0;
  private fading = false;
  /** 描いている途中の絵（無ければ null） */
  private job: HeroJob | null = null;

  constructor(private readonly scene: Phaser.Scene, id: string) {
    const beam = ensureBeamTexture(scene);
    const first = heroJob(scene, id);
    while (!runHeroJob(first)); // 初めの 1 枚は開く時に描き切る
    const k = heroKeys(id);
    const make = (depth: number): Layer => ({
      id: '',
      base: scene.add.image(0, 0, k.base).setName(TITLE_ART_NAME).setDepth(depth).setVisible(false),
      glow: scene.add.image(0, 0, k.glow).setName(TITLE_ART_NAME).setDepth(depth + 0.2).setBlendMode(Phaser.BlendModes.ADD).setVisible(false),
      beams: Array.from({ length: BEAMS }, () => scene.add.image(0, 0, beam).setName(TITLE_ART_NAME).setOrigin(0, 0.5).setDepth(depth + 0.1).setBlendMode(Phaser.BlendModes.ADD).setVisible(false)),
      spec: [],
      a: 0,
    });
    this.layers = [make(1), make(2)];
    scene.add.image(0, 0, ensureScrimTexture(scene)).setOrigin(0, 0).setDisplaySize(GAME_WIDTH, GAME_HEIGHT).setDepth(4);
    this.swap(id, true);
  }

  /** 任務の絵に替える（1 コマに 1 つずつ描き、描けたら重ねる。途中で別の任務を選べば描きかけは捨てる） */
  show(id: string): void {
    if ((this.job?.id ?? this.layers[this.front]!.id) === id) return;
    this.job = null;
    dropHeroTextures(this.scene, [this.layers[0]!.id, this.layers[1]!.id]);
    if (this.layers[this.front]!.id !== id) this.job = heroJob(this.scene, id);
  }

  /** 描けた絵を上に出す（now なら重ねずにすぐ） */
  private swap(id: string, now: boolean): void {
    const old = this.layers[this.front]!;
    this.front = 1 - this.front;
    const l = this.layers[this.front]!;
    const k = heroKeys(id);
    l.id = id;
    l.base.setTexture(k.base).setDisplaySize(POSTER_W, POSTER_H).setDepth(2).setVisible(true);
    l.glow.setTexture(k.glow).setDisplaySize(POSTER_W, POSTER_H).setDepth(2.2).setVisible(true);
    l.spec = POSTERS[id]!.beams;
    l.beams.forEach((b, i) => b.setDepth(2.1).setVisible(i < l.spec.length));
    old.base.setDepth(1);
    old.glow.setDepth(1.2);
    for (const b of old.beams) b.setDepth(1.1);
    old.a = 1; // 重ねる途中で次を選んでも、下の絵は濃いまま（背景が透けて一瞬暗くならない）
    l.a = now ? 1 : 0;
    this.fading = !now;
    if (now) this.hideBack();
    else this.place(old);
    this.place(l);
    dropHeroTextures(this.scene, [old.id, id]);
  }

  update(dtMs: number): void {
    this.t += Math.min(dtMs, 100) / 1000;
    if (this.job && runHeroJob(this.job)) {
      const id = this.job.id;
      this.job = null;
      this.swap(id, false);
    }
    const l = this.layers[this.front]!;
    if (this.fading) {
      l.a = Math.min(1, l.a + dtMs / TITLE_HERO_FADE_MS);
      if (l.a >= 1) {
        this.fading = false;
        this.hideBack();
      } else this.place(this.layers[1 - this.front]!);
    }
    this.place(l);
  }

  destroy(): void {
    this.job = null;
    dropHeroTextures(this.scene, []);
  }

  private hideBack(): void {
    const b = this.layers[1 - this.front]!;
    b.base.setVisible(false);
    b.glow.setVisible(false);
    for (const i of b.beams) i.setVisible(false);
  }

  /** 1 組の位置・倍率・濃さ・灯り */
  private place(l: Layer): void {
    if (l.id === '') return;
    const t = this.t;
    const s = TITLE_HERO_ZOOM + TITLE_HERO_ZOOM_AMP * Math.sin((TAU * t) / TITLE_HERO_ZOOM_S);
    const cx = GAME_WIDTH / 2 + TITLE_HERO_PAN_PX * Math.sin((TAU * t) / TITLE_HERO_PAN_S);
    const cy = GAME_HEIGHT / 2;
    l.base.setPosition(cx, cy).setDisplaySize(POSTER_W * s, POSTER_H * s).setAlpha(l.a);
    const flick = 0.6 * Math.sin(t * 7.3) + 0.4 * Math.sin(t * 17.9 + 1.3);
    l.glow.setPosition(cx, cy).setDisplaySize(POSTER_W * s, POSTER_H * s).setAlpha(l.a * (TITLE_HERO_GLOW_A + TITLE_HERO_GLOW_AMP * flick));
    for (let i = 0; i < l.spec.length && i < BEAMS; i++) {
      const b = l.spec[i]!;
      const im = l.beams[i]!;
      im.setPosition(cx + (b.x - POSTER_W / 2) * s, cy + (b.y - POSTER_H / 2) * s);
      im.setScale((b.len / POSTER_BEAM_W) * s, ((b.half * 2) / (POSTER_BEAM_H - 4)) * s);
      im.setRotation(b.ang + b.amp * Math.sin((TAU * t) / b.period)).setAlpha(l.a * b.a);
    }
  }
}
