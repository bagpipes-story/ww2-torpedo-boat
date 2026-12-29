// Title の一枚絵の持ち主（v0.13.3）: 選んだ任務の絵を画面いっぱいに敷き、替えた時は数コマに分けて描き、描けたら上に重ねて薄くから濃くする。絵はゆっくり動き、灯りは明滅し、探照灯は振れる。
// v0.13.5: 出撃準備（ui/briefing-view）も同じ絵を続けて使う＝置き方（HeroFrame）を外から決められ、右の縁を越えた所は鏡の写しが続き、時計と絵のテクスチャを次の画面へ渡せる（描き直さない）。
// 絵が切り替わる途中で「出撃準備」を押した時（札の 2 度押し）は、下の絵と濃さも渡して切り替わりを続ける（under。絵が 1 コマで替わらない）。
// 物は作る時の 2 組（前と今）だけで、update は位置・倍率・濃さ・角を書くだけ（確保なし。§7）。
import Phaser from 'phaser';
import { ensureBeamTexture, ensureScrimTexture, dropHeroTextures, heroJob, heroKeys, POSTER_BEAM_H, POSTER_BEAM_W, runHeroJob, type HeroJob } from '../assets/poster-art';
import { GAME_HEIGHT, GAME_WIDTH } from '../config/game-config';
import { POSTERS } from '../config/title-poster-config';
import type { PosterBeam } from '../config/title-poster-types';
import {
  TITLE_ART_NAME, TITLE_HERO_FADE_MS, TITLE_HERO_GLOW_A, TITLE_HERO_GLOW_AMP, TITLE_HERO_PAN_PX, TITLE_HERO_PAN_S, TITLE_HERO_ZOOM, TITLE_HERO_ZOOM_AMP, TITLE_HERO_ZOOM_S, type HeroFrame,
} from '../config/title-layout-config';
import { POSTER_H, POSTER_W } from '../assets/poster-scene';

const BEAMS = 2;
const TAU = Math.PI * 2;

/** Title の置き方（画面の中央） */
export function titleFrame(): HeroFrame {
  return { z: TITLE_HERO_ZOOM, ox: (GAME_WIDTH - POSTER_W * TITLE_HERO_ZOOM) / 2, oy: (GAME_HEIGHT - POSTER_H * TITLE_HERO_ZOOM) / 2 };
}

/** 切り替わる途中の下の絵（id）と、上の絵の濃さ（0 = まだ描いている） */
export interface HeroUnder {
  id: string;
  a: number;
}

export interface TitleHeroOptions {
  /** 絵の動きの時計（前の画面の続き。秒） */
  t?: number;
  /** 出撃準備: 自分の暗がりを敷く・右の縁の続き（鏡の写し）・まだ描いていない絵は 1 コマに 1 つずつ描いて浮かべる */
  briefing?: boolean;
  /** 前の画面が切り替わりの途中だった時の下の絵（テクスチャが無ければ使わない） */
  under?: HeroUnder | null;
}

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
  /** 切り替わりが終わるまで消さない絵（前の画面から貰った下の絵） */
  private held: string[] = [];
  /** 置き方（書き換えてよい。次の update で効く） */
  readonly frame: HeroFrame = titleFrame();
  /** 右の縁の続き（出撃準備だけ） */
  private readonly mirror: Phaser.GameObjects.Image | null;

  constructor(private readonly scene: Phaser.Scene, id: string, o: TitleHeroOptions = {}) {
    this.t = o.t ?? 0;
    const beam = ensureBeamTexture(scene);
    const first = heroJob(scene, id);
    const later = o.briefing === true && first.left.length > 0;
    if (!later) while (!runHeroJob(first)); // 初めの 1 枚は開く時に描き切る（出撃準備で絵がまだ無い時だけ、後のコマで）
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
    this.mirror = o.briefing ? scene.add.image(0, 0, k.base).setName(TITLE_ART_NAME).setFlipX(true).setDepth(2).setVisible(false) : null;
    if (!o.briefing) scene.add.image(0, 0, ensureScrimTexture(scene)).setOrigin(0, 0).setDisplaySize(GAME_WIDTH, GAME_HEIGHT).setDepth(4);
    const u = o.under;
    if (u && u.id !== id && scene.textures.exists(heroKeys(u.id).base) && scene.textures.exists(heroKeys(u.id).glow)) {
      this.held = [id, u.id];
      this.swap(u.id, true);
      if (!later) {
        this.swap(id, false);
        this.layers[this.front]!.a = u.a;
      }
    } else if (!later) this.swap(id, true);
    if (later) this.job = first;
  }

  /** 今の時計（次の画面へ渡す） */
  get clock(): number {
    return this.t;
  }

  /** 切り替わる途中なら、次の画面へ渡す下の絵と上の絵の濃さ（途中でなければ null） */
  get under(): HeroUnder | null {
    const front = this.layers[this.front]!;
    if (this.job) return front.id === '' ? null : { id: front.id, a: 0 };
    return this.fading ? { id: this.layers[1 - this.front]!.id, a: front.a } : null;
  }

  /** 絵を描いている途中か */
  get painting(): boolean {
    return this.job !== null;
  }

  /** 描いているか、重ねて替えている途中か（選択画面の先回りが待つ） */
  get busy(): boolean {
    return this.job !== null || this.fading;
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
    this.mirror?.setTexture(k.base);
    old.base.setDepth(1);
    old.glow.setDepth(1.2);
    for (const b of old.beams) b.setDepth(1.1);
    old.a = 1; // 重ねる途中で次を選んでも、下の絵は濃いまま（背景が透けて一瞬暗くならない）
    l.a = now ? 1 : 0;
    this.fading = !now;
    if (now) this.hideBack();
    else this.place(old);
    this.place(l);
    dropHeroTextures(this.scene, [old.id, id, ...this.held]);
  }

  /** paint = false なら描く仕事を次のコマへ送る（ほかの物を作っているコマ） */
  update(dtMs: number, paint = true): void {
    this.t += Math.min(dtMs, 100) / 1000;
    if (paint && this.job && runHeroJob(this.job)) {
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
        this.releaseHeld();
      } else this.place(this.layers[1 - this.front]!);
    }
    this.place(l);
  }

  /** 前の画面から貰った下の絵は、切り替わったら消す（大きいテクスチャ。隠れた組は今の絵に付け替えてから） */
  private releaseHeld(): void {
    if (this.held.length === 0) return;
    this.held = [];
    const f = this.layers[this.front]!;
    const b = this.layers[1 - this.front]!;
    b.id = f.id;
    b.base.setTexture(heroKeys(f.id).base);
    b.glow.setTexture(heroKeys(f.id).glow);
    dropHeroTextures(this.scene, [f.id]);
  }

  /** 絵のテクスチャを消す（keepId の任務の絵〔描きかけなら残さない〕と、切り替わりの途中の下の絵 under だけは次の画面のために残す） */
  destroy(keepId?: string, under: HeroUnder | null = null): void {
    const keep = keepId !== undefined && this.job?.id !== keepId ? [keepId] : [];
    this.job = null;
    dropHeroTextures(this.scene, under ? [...keep, under.id] : keep);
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
    const f = this.frame;
    const s = f.z + TITLE_HERO_ZOOM_AMP * Math.sin((TAU * t) / TITLE_HERO_ZOOM_S);
    const cx = f.ox + (POSTER_W / 2) * f.z + TITLE_HERO_PAN_PX * Math.sin((TAU * t) / TITLE_HERO_PAN_S);
    const cy = f.oy + (POSTER_H / 2) * f.z;
    l.base.setPosition(cx, cy).setDisplaySize(POSTER_W * s, POSTER_H * s).setAlpha(l.a);
    if (this.mirror) this.mirror.setPosition(cx + POSTER_W * s - 1, cy).setDisplaySize(POSTER_W * s, POSTER_H * s).setAlpha(l.a).setVisible(cx + (POSTER_W / 2) * s < GAME_WIDTH);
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
