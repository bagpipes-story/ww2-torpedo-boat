// 煙幕の見た目。判断は core/smoke（円の並び）。1 枚の層に、全部の煙の「縁のほつれ → 下の暗い塊 → 中の塊 → 月に照らされた頂」を順に重ねる＝円が並んで見えず、転がる 1 つの土手になる（絵は火の束の煙の玉＝砲と火災の煙と同じ。systems/smoke-quads）。
// 円の半径の内は濃く、外へは少しだけはみ出す（遮る広さが目で分かる）。生まれた煙は艇尾で膨らみ、風下へ少し流れながら転がり、残り時間で薄れる。
// Canvas のレンダラーでは今までの円の Image で描く。§7: 確保は constructor だけ。
import type Phaser from 'phaser';
import { DEPTH, RENDER_SCALE, TEXTURE_KEYS } from '../config/game-config';
import { SMOKE_POOL_SIZE, SMOKE_PUFF_ALPHA, SMOKE_PUFF_TEX_RADIUS_UNITS } from '../config/ui-config';
import { mixRgb } from '../assets/sea-shape';
import { WIND_DEG, WIND_MPS } from '../config/fire-art-config';
import { SCREEN_DRIFT_MAX, SCREEN_GROW_S, SCREEN_LAYERS, SCREEN_WIND } from '../config/water-art-config';
import type { SmokeParams, SmokeState } from '../core/smoke';
import { addQuadLayer, type QuadPen } from './quad-pen';
import { seaPhase } from './sea-phase';
import { SMOKE_FORMS, SmokeQuads } from './smoke-quads';

const SHADES = 8;
/** 層ごとの色（新しい → 古い。毎フレーム混ぜない）と、風の向き */
const TINTS = SCREEN_LAYERS.map((l) => Array.from({ length: SHADES + 1 }, (_, i) => mixRgb(l.tint[0], l.tint[1], i / SHADES)));
const WX = Math.sin((WIND_DEG * Math.PI) / 180);
const WY = -Math.cos((WIND_DEG * Math.PI) / 180);

export class SmokeScreen {
  private readonly puffs: Phaser.GameObjects.Image[] = [];
  private readonly layer: Phaser.GameObjects.Image | null;
  private state: SmokeState | null = null;
  private any = false;

  constructor(scene: Phaser.Scene, private readonly params: SmokeParams) {
    const smoke = new SmokeQuads(scene);
    this.layer = smoke.tex === null ? null : addQuadLayer(scene, DEPTH.smoke, (pen) => {
      if (this.any) this.draw(pen, smoke);
    });
    if (this.layer !== null) return;
    const scale = params.puffRadiusM / SMOKE_PUFF_TEX_RADIUS_UNITS / RENDER_SCALE;
    for (let i = 0; i < SMOKE_POOL_SIZE; i++) {
      this.puffs.push(scene.add.image(0, 0, TEXTURE_KEYS.smokePuff).setScale(scale).setDepth(DEPTH.smoke).setVisible(false));
    }
  }

  private draw(pen: QuadPen, smoke: SmokeQuads): void {
    smoke.use(pen);
    const list = this.state!.puffs;
    const R = this.params.puffRadiusM;
    const life = this.params.puffLifetimeS;
    for (let l = 0; l < SCREEN_LAYERS.length; l++) {
      const L = SCREEN_LAYERS[l]!;
      for (let i = 0; i < list.length; i++) {
        const p = list[i]!;
        if (!p.active) continue;
        const age = life - p.leftS;
        const old = Math.min(1, age / (life * 0.7));
        const born = Math.min(1, age / SCREEN_GROW_S);
        const grow = 0.4 + 0.6 * (1 - (1 - born) * (1 - born));
        const fade = Math.min(1, (p.leftS / life) * 1.5) * Math.min(1, age / 0.25);
        const r = R * L.size * grow * (1 + 0.07 * Math.sin(seaPhase.t * 0.6 + i * 1.7 + l) + 0.13 * Math.sin(i * 4.3 + l * 2.1));
        if (!pen.near(p.x, p.y, r * 1.6)) continue;
        const a = 0.4 * Math.sin(i * 2.4 + l * 1.3) + 0.5 * Math.sin(L.spin * age * 2 + i); // 上からの光で描いた玉＝大きくは回さず、ゆっくり転がす
        const drift = Math.min(SCREEN_DRIFT_MAX * R, SCREEN_WIND * WIND_MPS * age * (0.7 + 0.3 * Math.sin(i * 2.9 + l)));
        const lift = L.lift * R * (1 - 0.5 * old); // 頂の塊は上（月の側）へ＝厚みに見える。古い煙は平たい
        const jx = R * (l === 0 ? 0.34 : 0.17) * Math.sin(i * 5.1 + l * 2.2);
        const jy = R * (l === 0 ? 0.3 : 0.15) * Math.cos(i * 3.7 + l * 1.9);
        const frame = L.frame[0] + (L.frame[1] - L.frame[0]) * Math.min(1, age / (life * 0.85));
        smoke.draw(pen, (i * 2 + l * 3) % SMOKE_FORMS, frame, p.x + WX * drift + jx - lift * 0.45, p.y + WY * drift + jy - lift, r, Math.cos(a), Math.sin(a), (i + l) % 2 === 1, TINTS[l]![Math.round(SHADES * old)]!, (L.alpha[0] + (L.alpha[1] - L.alpha[0]) * old) * fade);
      }
    }
  }

  /** 毎フレーム: 生きている煙の位置と濃さ（残り時間で薄く） */
  updateVisuals(state: SmokeState, params: SmokeParams): void {
    if (this.layer !== null) {
      this.state = state;
      this.any = false;
      for (let i = 0; i < state.puffs.length; i++) if (state.puffs[i]!.active) this.any = true;
      return;
    }
    const n = Math.min(this.puffs.length, state.puffs.length);
    for (let i = 0; i < n; i++) {
      const puff = state.puffs[i]!;
      const img = this.puffs[i]!;
      if (!puff.active) {
        if (img.visible) img.setVisible(false);
        continue;
      }
      img.setPosition(puff.x, puff.y).setAlpha(SMOKE_PUFF_ALPHA * Math.min(1, (puff.leftS / params.puffLifetimeS) * 1.5));
      if (!img.visible) img.setVisible(true);
    }
  }

  destroy(): void {
    this.layer?.destroy();
    for (const p of this.puffs) p.destroy();
  }
}
