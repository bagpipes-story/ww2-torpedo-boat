// 艦の傷みの煙の玉のプール（v0.13.1 IP6。systems/ship-damage-fx が 1 つ持つ）: 出した時の段（小破・中破・大破）の値（寿命・半径・濃さ・色）で、傷の場所から風下へ流れて膨らみ、薄れて消える。
// 色は年の割合で段ごとの並びを進む（中破・大破は根元が炎に照らされた橙 → 茶灰・灰黒）。艦が動けば煙の帯が尾を引く。見えなくなった持ち主の玉は SHIP_SMOKE_HIDE_S で消す（R26）。沈んだ艦の玉は寿命まで流れて薄れる。
// 乱数を引かない（揺れは core/damage-smoke の決まった hash）。§7: 確保は constructor だけ（Image のプール・型付き配列）。
import type Phaser from 'phaser';
import {
  SHIP_SMOKE_ALPHA, SHIP_SMOKE_DEPTH, SHIP_SMOKE_DRIFT_DEG, SHIP_SMOKE_DRIFT_JITTER_DEG, SHIP_SMOKE_DRIFT_MPS, SHIP_SMOKE_FADE_IN, SHIP_SMOKE_HIDE_S, SHIP_SMOKE_JITTER_SHARE, SHIP_SMOKE_LIFE_S,
  SHIP_SMOKE_PUFFS_MAX, SHIP_SMOKE_PUFFS_PER_SHIP, SHIP_SMOKE_R0_M, SHIP_SMOKE_R1_M, SHIP_SMOKE_SPEED_JITTER, SHIP_SMOKE_SPIN, SHIP_SMOKE_TEX_KEY, SHIP_SMOKE_TEX_PX, SHIP_SMOKE_TINT_STEP, SHIP_SMOKE_TINTS,
} from '../config/ship-damage-art-config';
import { damageSmokeAlpha, damageSmokeRadiusM, smokeHash01 } from '../core/damage-smoke';

/** 煙の持ち主の見え方: 隠れている（玉をすぐ消す）・見えている・沈んで船体の絵が消えた（玉は寿命まで） */
export const SMOKE_OWNER_HIDDEN = 0;
export const SMOKE_OWNER_SHOWN = 1;
export const SMOKE_OWNER_SUNK = 2;

const DEG = Math.PI / 180;

export class ShipSmokeFx {
  /** 玉の数（艦の数 × 1 隻ぶん。上限まで） */
  readonly pool: number;
  private readonly puffs: Phaser.GameObjects.Image[] = [];
  /** 玉ごと: 持ち主・段（値の並び）・年・見えない持ち主の秒・位置・速さ・回り・大きさの倍・今の色の番号 */
  private readonly owner: Int16Array;
  private readonly kind: Uint8Array;
  private readonly age: Float32Array;
  private readonly hidden: Float32Array;
  private readonly px: Float32Array;
  private readonly py: Float32Array;
  private readonly vx: Float32Array;
  private readonly vy: Float32Array;
  private readonly spin: Float32Array;
  private readonly size: Float32Array;
  private readonly tint: Int8Array;
  private next = 0;

  constructor(scene: Phaser.Scene, ships: number) {
    const n = (this.pool = Math.min(SHIP_SMOKE_PUFFS_MAX, ships * SHIP_SMOKE_PUFFS_PER_SHIP));
    this.owner = new Int16Array(n).fill(-1);
    this.kind = new Uint8Array(n);
    this.age = new Float32Array(n).fill(Infinity);
    this.hidden = new Float32Array(n);
    this.px = new Float32Array(n);
    this.py = new Float32Array(n);
    this.vx = new Float32Array(n);
    this.vy = new Float32Array(n);
    this.spin = new Float32Array(n);
    this.size = new Float32Array(n);
    this.tint = new Int8Array(n).fill(-1);
    for (let k = 0; k < n; k++) this.puffs.push(scene.add.image(0, 0, SHIP_SMOKE_TEX_KEY).setDepth(SHIP_SMOKE_DEPTH).setVisible(false));
  }

  /**
   * 玉を 1 つ出す: 艦 i・段 st・その艦の c 個目・傷の場所 (x, y)・艦の大きさの倍と船幅 m（出る所の揺れ）。
   * 空いている玉だけを使う（寿命は段で違う＝順に回すだけでは、大破のまだ見えている玉を使い直して煙が途中で飛んだ）。空きが無ければ出さない
   */
  emit(i: number, st: number, c: number, x: number, y: number, size: number, beamM: number): void {
    let k = this.next;
    for (let tries = 1; this.age[k] !== Infinity; tries++) {
      if (tries >= this.pool) return;
      k = (k + 1) % this.pool;
    }
    this.next = (k + 1) % this.pool;
    const n = ((i << 20) + c) * 7;
    const j = beamM * SHIP_SMOKE_JITTER_SHARE;
    const ang = (SHIP_SMOKE_DRIFT_DEG + (smokeHash01(n + 2) * 2 - 1) * SHIP_SMOKE_DRIFT_JITTER_DEG) * DEG;
    const sp = SHIP_SMOKE_DRIFT_MPS * (1 + (smokeHash01(n + 3) * 2 - 1) * SHIP_SMOKE_SPEED_JITTER);
    this.owner[k] = i;
    this.kind[k] = st;
    this.age[k] = 0;
    this.hidden[k] = 0;
    this.px[k] = x + (smokeHash01(n) * 2 - 1) * j;
    this.py[k] = y + (smokeHash01(n + 1) * 2 - 1) * j;
    this.vx[k] = Math.sin(ang) * sp;
    this.vy[k] = -Math.cos(ang) * sp;
    this.spin[k] = (smokeHash01(n + 4) * 2 - 1) * SHIP_SMOKE_SPIN;
    this.size[k] = size * (0.85 + 0.3 * smokeHash01(n + 5));
    this.tint[k] = -1;
    this.puffs[k]!.setRotation(smokeHash01(n + 6) * Math.PI * 2);
  }

  /** 毎フレーム（vis[i]＝艦 i の見え方 SMOKE_OWNER_*） */
  update(realDt: number, vis: Uint8Array): void {
    for (let k = 0; k < this.pool; k++) {
      if (this.age[k] === Infinity) continue;
      const img = this.puffs[k]!;
      const st = this.kind[k]!;
      this.age[k] = this.age[k]! + realDt;
      if (vis[this.owner[k]!] === SMOKE_OWNER_HIDDEN) this.hidden[k] = this.hidden[k]! + realDt;
      const u = this.age[k]! / SHIP_SMOKE_LIFE_S[st]!;
      const a = damageSmokeAlpha(u, SHIP_SMOKE_ALPHA[st]!, SHIP_SMOKE_FADE_IN, this.hidden[k]!, SHIP_SMOKE_HIDE_S);
      if (a <= 0) {
        this.age[k] = Infinity;
        if (img.visible) img.setVisible(false);
        continue;
      }
      this.px[k] = this.px[k]! + this.vx[k]! * realDt;
      this.py[k] = this.py[k]! + this.vy[k]! * realDt;
      const tints = SHIP_SMOKE_TINTS[st]!;
      const step = Math.min(tints.length - 1, Math.floor(u / SHIP_SMOKE_TINT_STEP));
      if (step !== this.tint[k]) {
        this.tint[k] = step;
        img.setTint(tints[step]!);
      }
      // 絵は固定の画素（描画倍率に依らない）＝倍は 世界の直径 ÷ px（v0.9.1 IP2 の中破の煙は描画倍率でも割っていて、iPhone〔1.64〕では 6 割の大きさだった）
      img.setPosition(this.px[k]!, this.py[k]!).setScale((2 * damageSmokeRadiusM(u, SHIP_SMOKE_R0_M[st]!, SHIP_SMOKE_R1_M[st]!) * this.size[k]!) / SHIP_SMOKE_TEX_PX).setAlpha(a);
      img.rotation += this.spin[k]! * realDt;
      if (!img.visible) img.setVisible(true);
    }
  }

  destroy(): void {
    for (const g of this.puffs) g.destroy();
    this.puffs.length = 0;
  }
}
