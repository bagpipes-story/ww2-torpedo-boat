// 空の光の照り返し: 月のある夜は画面に固定した斜めの帯の中だけ波頭が青白く光る（照らされた海の絵を世界の座標で貼る＝波と一緒に流れ、帯だけがカメラに付いて来る。本当の月の道と同じ）。
// 昼は画面の全部の波頭に淡い朝の光を、同じ絵で（前は白い短い筋を散らしていて塵に見えた）。夜明けは昼の割合で入れ替わる。月の無い夜は出さない。Canvas のレンダラーでは出さない。§7: 確保は作る時だけ。
import type Phaser from 'phaser';
import { SEA_ART_DEPTH } from '../config/sea-art-config';
import { DAY_GLADE_ALPHA, DAY_GLADE_TINT, MOON_GLADE_ALPHA, MOON_GLADE_TINT, SEA_LIT_KEY } from '../config/water-art-config';
import type { MoonPhase } from '../core/visibility';
import { addQuadLayer, glTextureOf, packTint, type QuadPen } from './quad-pen';
import { seaU, seaV } from './sea-phase';

type Section = readonly (readonly [number, number])[];
/** 月の帯の横の断面（画面の幅の割合 → 明るさ）と、朝の光の横の断面（どこも光り、右寄りが明るい） */
const MOON: Section = [[-0.12, 0], [0.06, 0.25], [0.2, 0.8], [0.32, 1], [0.45, 0.72], [0.64, 0.28], [0.86, 0.1], [1.12, 0.04]];
const DAY: Section = [[-0.12, 0.5], [0.1, 0.55], [0.3, 0.66], [0.5, 0.84], [0.66, 1], [0.82, 0.94], [0.98, 0.74], [1.12, 0.6]];
/** 帯の傾き（画面の高さの割合だけ下で右へ） */
const SLANT = 0.32;
const ROWS = 6;
const into = (a: number, hi: number): number => (a < 0 ? 0 : a > hi ? hi : a);

export class MoonGlade {
  readonly on: boolean;
  private readonly layer: Phaser.GameObjects.Image;
  private night = 1;

  constructor(scene: Phaser.Scene, moon: MoonPhase, private readonly bounds: { readonly width: number; readonly height: number }) {
    const base = MOON_GLADE_ALPHA[moon];
    const cam = scene.cameras.main;
    const sea = glTextureOf(scene, SEA_LIT_KEY);
    this.on = base > 0 && sea !== null;
    this.night = moon === 'day' ? 0 : 1;
    this.layer = addQuadLayer(scene, SEA_ART_DEPTH + 0.01, (pen) => {
      if (sea === null) return;
      const moonA = base * this.night;
      const dayA = DAY_GLADE_ALPHA * (1 - this.night);
      if (moonA <= 0.004 && dayA <= 0.004) return;
      pen.use(sea);
      if (moonA > 0.004) this.band(pen, cam.worldView, MOON, MOON_GLADE_TINT, moonA, 0.55);
      if (dayA > 0.004) this.band(pen, cam.worldView, DAY, DAY_GLADE_TINT, dayA, 0.25);
    });
  }

  /** 縦の帯を並べて貼る（tail は下の端で暗くなる割合） */
  private band(pen: QuadPen, v: Phaser.Geom.Rectangle, S: Section, rgb: number, alpha: number, tail: number): void {
    for (let i = 0; i + 1 < S.length; i++) {
      const [q0, b0] = S[i]!;
      const [q1, b1] = S[i + 1]!;
      pen.cut();
      for (let j = 0; j <= ROWS; j++) {
        const f = j / ROWS;
        const g = alpha * (1 - tail * f); // 光の側（上）ほど明るい
        const y = into(v.y + f * v.height, this.bounds.height); // 世界の外の海は無地のまま（縁で止める）
        const x0 = into(v.x + (q0 + SLANT * (f - 0.5) * 0.5) * v.width, this.bounds.width);
        const x1 = into(v.x + (q1 + SLANT * (f - 0.5) * 0.5) * v.width, this.bounds.width);
        pen.row(x0, y, seaU(x0, y), seaV(x0, y), packTint(rgb, g * b0), x1, y, seaU(x1, y), seaV(x1, y), packTint(rgb, g * b1));
      }
    }
  }

  /** 夜の割合（夜明けへ向けて月の帯を消し、朝の光を入れる） */
  setNight(f: number): void {
    this.night = f;
  }

  destroy(): void {
    this.layer.destroy();
  }
}
