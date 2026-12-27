// 船体に残る命中の跡（v0.13.16）: 魚雷の当たった所に焦げた穴と小さな炎が残り、大砲の弾の当たった所は焦げと、しばらく赤く光る燃え残り＝どこに何発当てたかが数えられる。
// 跡は艦と一緒に動く（艦の中の点で覚える）。見えない艦・沈んで薄れた艦の跡は出さない（隠れた敵の位置を指さない）。艦の傷みの 3 段階（systems/ship-damage-fx）とは別＝段の絵は今までの場所のまま。
// 持ち主は ship-damage-fx（艦のいる世界だけ）。呼ぶのは火の道具箱（systems/fire-kit の hit）と爆発（explosion-fx の魚雷の命中）。§7: 確保は constructor だけ。乱数は絵だけ。世界は読むだけ。
import type Phaser from 'phaser';
import { FLAME_FRAMES, FRAME_GLOW, SOOT_FRAMES } from '../assets/fire-atlas';
import {
  FIRE_TEX_A, FIRE_TEX_B, FLAME_BASE_Y, FLAME_BODY_PX, FLAME_LOOP_S, FLAME_N, GLOW_PX, LIGHT_AIR_SHARE, LIGHT_FIRE, SMOKE_BLAST, SOOT_PX, WIND_DEG, WOUND_EMBER_M, WOUND_EMBER_S, WOUND_FLAMES,
  WOUND_FLAME_S, WOUND_LIGHT, WOUND_SLOTS, WOUND_SMOKE_S, WOUND_SOOT_S,
} from '../config/fire-art-config';
import { FX_DEPTH } from '../config/fx-depth-config';
import type { SeededRng } from '../core/rng';
import type { LightFx } from './light-fx';
import type { SmokeField } from './smoke-field';

type Img = Phaser.GameObjects.Image;
/** 船体の絵の読む所 */
interface Hull {
  readonly visible: boolean; readonly alpha: number; readonly x: number; readonly y: number; readonly rotation: number; readonly displayWidth: number; readonly displayHeight: number;
}
interface Ship { readonly sprite: Hull }

const N = WOUND_SLOTS;
const NF = WOUND_FLAMES;
const WX = Math.sin((WIND_DEG * Math.PI) / 180);
const WY = -Math.cos((WIND_DEG * Math.PI) / 180);

export class HullWounds {
  private readonly soot: Img[] = [];
  private readonly ember: Img[] = [];
  private readonly flame: Img[] = [];
  private readonly age = new Float32Array(N).fill(Infinity);
  private readonly ship = new Int16Array(N);
  /** 艦の中の点（右舷へ船幅の割合・艦首へ長さの割合）・焦げの直径 m・燃え残りの直径 m */
  private readonly u = new Float32Array(N);
  private readonly v = new Float32Array(N);
  private readonly d = new Float32Array(N);
  private readonly e = new Float32Array(N);
  /** 炎: 跡の番号（−1 は空き）・直径 m */
  private readonly of = new Int16Array(NF).fill(-1);
  private readonly fd = new Float32Array(NF);
  private readonly fr = new Int16Array(NF).fill(-1);
  private next = 0;
  private nextF = 0;
  private t = 0;

  /** 次の煙までの秒（炎ごと） */
  private readonly smokeIn = new Float32Array(NF);
  /** 穴の炎が海と甲板を照らす光の枠（systems/light-fx から炎の数だけ借りる） */
  private readonly lightAt: number;

  constructor(scene: Phaser.Scene, private readonly ships: readonly Ship[], private readonly rng: SeededRng, private readonly smoke: SmokeField | null = null, private readonly light: LightFx | null = null) {
    this.lightAt = light ? light.borrow(NF) : -1;
    for (let i = 0; i < N; i++) {
      this.soot.push(scene.add.image(0, 0, FIRE_TEX_B, SOOT_FRAMES[i % SOOT_FRAMES.length]!).setDepth(FX_DEPTH.burn).setVisible(false));
      this.ember.push(scene.add.image(0, 0, FIRE_TEX_B, FRAME_GLOW).setTint(LIGHT_FIRE).setDepth(FX_DEPTH.hullLight).setVisible(false));
    }
    for (let k = 0; k < NF; k++) {
      this.flame.push(scene.add.image(0, 0, FIRE_TEX_A, FLAME_FRAMES[k % FLAME_FRAMES.length]![0]).setOrigin(0.5, FLAME_BASE_Y).setRotation(((WIND_DEG + ((k * 5) % 7) * 3 - 9) * Math.PI) / 180).setDepth(FX_DEPTH.flame).setVisible(false));
    }
  }

  /** 魚雷の命中: 舷側の大きめの穴と、しばらく燃える小さな炎。戻りは船体に当たったか（偽なら海の中の爆発） */
  torpedo(x: number, y: number): boolean {
    const i = this.mark(x, y, 0.42, 1);
    if (i < 0) return false;
    const k = this.nextF;
    this.nextF = (k + 1) % NF;
    this.of[k] = i;
    this.smokeIn[k] = 2.2; // 水柱が崩れてから
    this.fd[k] = 11 + 0.3 * this.ships[this.ship[i]!]!.sprite.displayWidth;
    this.fr[k] = -1;
    return true;
  }

  /** 大砲の弾の命中（口径 mm）: 小さな焦げと、赤く光る燃え残り */
  shell(x: number, y: number, calMm: number): void {
    this.mark(x, y, Math.min(0.34, 0.1 + calMm * 0.0009), 0.9);
  }

  /** (x, y) の一番近い艦に跡を 1 つ（size は船幅の割合）。船体から離れていれば −1 */
  private mark(x: number, y: number, size: number, glow: number): number {
    let best = -1;
    let bu = 0;
    let bv = 0;
    let bd = 0.9; // 船体の箱からのはみ出し（船幅の割合）の上限
    for (let k = 0; k < this.ships.length; k++) {
      const h = this.ships[k]!.sprite;
      if (!h.visible || h.alpha < 0.5) continue;
      const dx = x - h.x;
      const dy = y - h.y;
      const s = Math.sin(h.rotation);
      const c = Math.cos(h.rotation);
      const u = (dx * c + dy * s) / h.displayWidth;
      const v = (dx * s - dy * c) / h.displayHeight;
      const off = Math.max(Math.abs(u) - 0.5, ((Math.abs(v) - 0.5) * h.displayHeight) / h.displayWidth, 0);
      if (off < bd) {
        bd = off;
        best = k;
        bu = u;
        bv = v;
      }
    }
    if (best < 0) return -1;
    const i = this.next;
    this.next = (i + 1) % N;
    for (let k = 0; k < NF; k++) if (this.of[k] === i) this.of[k] = -1; // 使い直す跡の炎は消す
    const h = this.ships[best]!.sprite;
    this.age[i] = 0;
    this.ship[i] = best;
    // 船体の中へ寄せる（艦首と艦尾は細い）
    const lim = 0.4 * Math.sqrt(Math.max(0.05, 1 - Math.pow(Math.abs(bv) * 2, 3)));
    this.u[i] = Math.max(-lim, Math.min(lim, bu));
    this.v[i] = Math.max(-0.46, Math.min(0.46, bv));
    this.d[i] = Math.max(9, size * h.displayWidth) * this.rng.nextRange(0.85, 1.2);
    this.e[i] = WOUND_EMBER_M * (0.7 + 1.1 * size) * glow;
    this.soot[i]!.setFlipX(this.rng.next() < 0.5);
    return i;
  }

  /** 毎フレーム（ship-damage-fx から。船体の絵の同期の後） */
  update(dt: number): void {
    this.t += dt;
    for (let i = 0; i < N; i++) {
      if (this.age[i] === Infinity) continue;
      const a = (this.age[i] = this.age[i]! + dt);
      const h = this.ships[this.ship[i]!]!.sprite;
      const soot = this.soot[i]!;
      const ember = this.ember[i]!;
      if (a >= WOUND_SOOT_S) {
        this.age[i] = Infinity;
        soot.setVisible(false);
        ember.setVisible(false);
        continue;
      }
      const show = h.visible && h.alpha > 0.1;
      if (!show) {
        if (soot.visible) soot.setVisible(false);
        if (ember.visible) ember.setVisible(false);
        continue;
      }
      const s = Math.sin(h.rotation);
      const c = Math.cos(h.rotation);
      const du = this.u[i]! * h.displayWidth;
      const dv = this.v[i]! * h.displayHeight;
      const x = h.x + du * c + dv * s;
      const y = h.y + du * s - dv * c;
      soot.setPosition(x, y).setRotation(h.rotation + i * 2.4).setScale(this.d[i]! / SOOT_PX).setAlpha(0.92 * h.alpha * Math.min(1, (WOUND_SOOT_S - a) / 6));
      if (!soot.visible) soot.setVisible(true);
      if (a < WOUND_EMBER_S) {
        const k = 1 - a / WOUND_EMBER_S;
        ember.setPosition(x, y).setScale((this.e[i]! * (1 + 0.5 * k)) / GLOW_PX).setAlpha(k * h.alpha * (0.85 + 0.15 * Math.sin(this.t * 13 + i)));
        if (!ember.visible) ember.setVisible(true);
      } else if (ember.visible) ember.setVisible(false);
    }
    for (let k = 0; k < NF; k++) this.burn(k, dt);
  }

  private burn(k: number, dt: number): void {
    const f = this.flame[k]!;
    const i = this.of[k]!;
    const a = i < 0 ? Infinity : this.age[i]!;
    if (a >= WOUND_FLAME_S || !this.soot[i]!.visible) {
      if (f.visible) {
        f.setVisible(false);
        this.light?.burn(this.lightAt + k, 0, 0, 1, 1, 0, 0, 1, 1, 0);
      }
      if (a >= WOUND_FLAME_S) this.of[k] = -1;
      return;
    }
    const grow = Math.min(1, Math.max(0, a - 0.35) / 0.8) * Math.min(1, (WOUND_FLAME_S - a) / 4);
    const fr = Math.floor((this.t / FLAME_LOOP_S + k * 0.37) * FLAME_N) % FLAME_N;
    if (fr !== this.fr[k]) {
      this.fr[k] = fr;
      f.setFrame(FLAME_FRAMES[k % FLAME_FRAMES.length]![fr]!, false, false);
    }
    const at = this.soot[i]!;
    f.setPosition(at.x, at.y).setScale((this.fd[k]! / FLAME_BODY_PX) * grow).setAlpha(Math.min(1, at.alpha * 1.2));
    if (!f.visible) f.setVisible(true);
    const R = this.fd[k]! * WOUND_LIGHT.reach;
    this.light?.burn(this.lightAt + k, at.x, at.y, R, R, 0, WOUND_LIGHT.level * grow * at.alpha, R, R, LIGHT_AIR_SHARE);
    this.smokeIn[k] = this.smokeIn[k]! - dt;
    if (this.smokeIn[k]! > 0 || this.smoke === null || at.alpha < 0.4) return;
    this.smokeIn[k] = WOUND_SMOKE_S;
    this.smoke.puff(this.rng, SMOKE_BLAST, at.x + WX * 0.4 * this.fd[k]!, at.y + WY * 0.4 * this.fd[k]!, 0.42 * this.fd[k]! * grow); // 穴から細い煙が風下へ
  }

  destroy(): void {
    for (const list of [this.soot, this.ember, this.flame]) {
      for (const g of list) g.destroy();
      list.length = 0;
    }
  }
}
