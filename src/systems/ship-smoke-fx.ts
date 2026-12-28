// 艦の傷みの煙の玉のプール（v0.13.1 IP6。systems/ship-damage-fx が 1 つ持つ）: 出した時の段（小破・中破・大破）の値（寿命・半径・濃さ・色）で、傷の場所から風下へ流れて膨らみ、薄れて消える。
// 色は年の割合で段ごとの並びを進む（中破・大破は根元が炎に照らされた橙 → 茶灰・灰黒）。艦が動けば煙の帯が尾を引く。見えなくなった持ち主の玉は SHIP_SMOKE_HIDE_S で消す（R26）。沈んだ艦の玉は寿命まで流れて薄れる。
// v0.13.16（甲板が煙に隠れない）: 船体の上にいる間の玉は薄く（SHIP_SMOKE_OVER_DECK）、離れるほど濃くなる。風が艦の軸に沿う時は、船体の上にいる間だけ風下の舷へ押して横から逃がす（艦は走るので、風の向きだけでは決まらない）。
// 乱数を引かない（揺れは core/damage-smoke の決まった hash）。§7: 確保は constructor だけ（Image のプール・型付き配列）。
import type Phaser from 'phaser';
import {
  SHIP_SMOKE_ALPHA, SHIP_SMOKE_DRIFT_JITTER_DEG, SHIP_SMOKE_FROM, SHIP_SMOKE_HIDE_S, SHIP_SMOKE_JITTER_SHARE, SHIP_SMOKE_JOIN_S, SHIP_SMOKE_LIFE_S, SHIP_SMOKE_STRETCH,
  SHIP_SMOKE_PUFFS_MAX, SHIP_SMOKE_PUFFS_PER_SHIP, SHIP_SMOKE_R0_M, SHIP_SMOKE_R1_M, SHIP_SMOKE_SIZE_POW, SHIP_SMOKE_SPEED_JITTER, SHIP_SMOKE_SPIN, SHIP_SMOKE_CLEAR_BEAMS, SHIP_SMOKE_OVER_DECK, SHIP_SMOKE_PUSH_MPS, SHIP_SMOKE_R0_BEAMS, SHIP_SMOKE_TINT_STEP, SHIP_SMOKE_TINTS, SHIP_SMOKE_UNDERLIT_EVERY, SHIP_SMOKE_UNDERLIT_TINTS,
} from '../config/ship-damage-art-config';
import { SMOKE_FRAMES } from '../assets/fire-atlas';
import { FIRE_TEX_B, WIND_DEG, WIND_MPS } from '../config/fire-art-config';
import { FX_DEPTH } from '../config/fx-depth-config';
import { smokeHash01 } from '../core/damage-smoke';
import { SHIP_DAMAGE_HEAVY } from '../core/ship-damage';
import type { FireView } from './fire-view';
import { SMOKE_PER_M, smokeAlpha, smokeFrame, smokeRadius } from './smoke-field';

/** 煙の持ち主の見え方: 隠れている（玉をすぐ消す）・見えている・沈んで船体の絵が消えた（玉は寿命まで） */
export const SMOKE_OWNER_HIDDEN = 0;
export const SMOKE_OWNER_SHOWN = 1;
export const SMOKE_OWNER_SUNK = 2;

const DEG = Math.PI / 180;
const WX = Math.sin(WIND_DEG * DEG);
const WY = -Math.cos(WIND_DEG * DEG);
/** 持ち主の船体の読む所 */
interface SmokeHull { readonly sprite: { readonly x: number; readonly y: number; readonly rotation: number; readonly displayWidth: number; readonly displayHeight: number } }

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
  /** 生まれた時の半径 m・寿命の終わりの半径 m */
  private readonly r0: Float32Array;
  private readonly r1: Float32Array;
  private readonly tint: Int8Array;
  /** 玉の形（コマ送りの組）と今のコマ（v0.13.16） */
  private readonly form: Uint8Array;
  private readonly frame: Int8Array;
  /** 下の炎に照らされた玉（1） */
  private readonly under: Uint8Array;
  /** 走る艦の細い煙: 進む向きへ伸ばす倍（玉ごと）と、艦ごとの直前の玉 */
  private readonly long: Float32Array;
  private readonly prev: Int16Array;
  private next = 0;

  constructor(scene: Phaser.Scene, private readonly ships: readonly SmokeHull[], private readonly view: FireView | null) {
    const n = (this.pool = Math.min(SHIP_SMOKE_PUFFS_MAX, ships.length * SHIP_SMOKE_PUFFS_PER_SHIP));
    this.owner = new Int16Array(n).fill(-1);
    this.kind = new Uint8Array(n);
    this.age = new Float32Array(n).fill(Infinity);
    this.hidden = new Float32Array(n);
    this.px = new Float32Array(n);
    this.py = new Float32Array(n);
    this.vx = new Float32Array(n);
    this.vy = new Float32Array(n);
    this.spin = new Float32Array(n);
    this.r0 = new Float32Array(n);
    this.r1 = new Float32Array(n);
    this.tint = new Int8Array(n).fill(-1);
    this.form = new Uint8Array(n);
    this.frame = new Int8Array(n).fill(-1);
    this.under = new Uint8Array(n);
    this.long = new Float32Array(n).fill(1);
    this.prev = new Int16Array(ships.length).fill(-1);
    for (let k = 0; k < n; k++) this.puffs.push(scene.add.image(0, 0, FIRE_TEX_B, SMOKE_FRAMES[0]![0]).setDepth(FX_DEPTH.shipSmoke).setVisible(false));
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
    const ang = (WIND_DEG + (smokeHash01(n + 2) * 2 - 1) * SHIP_SMOKE_DRIFT_JITTER_DEG) * DEG;
    const sp = WIND_MPS * (1 + (smokeHash01(n + 3) * 2 - 1) * SHIP_SMOKE_SPEED_JITTER);
    this.owner[k] = i;
    this.kind[k] = st;
    this.age[k] = 0;
    this.hidden[k] = 0;
    this.px[k] = x + (smokeHash01(n) * 2 - 1) * j;
    this.py[k] = y + (smokeHash01(n + 1) * 2 - 1) * j;
    this.vx[k] = Math.sin(ang) * sp;
    this.vy[k] = -Math.cos(ang) * sp;
    this.spin[k] = (smokeHash01(n + 4) * 2 - 1) * SHIP_SMOKE_SPIN;
    const big = Math.pow(size, SHIP_SMOKE_SIZE_POW) * (0.85 + 0.3 * smokeHash01(n + 5));
    this.r0[k] = Math.min(SHIP_SMOKE_R0_M[st]! * big, beamM * SHIP_SMOKE_R0_BEAMS); // 生まれたばかりの玉が甲板を丸ごと覆わない
    this.r1[k] = SHIP_SMOKE_R1_M[st]! * big;
    this.tint[k] = -1;
    this.form[k] = Math.floor(smokeHash01(n + 8) * SMOKE_FRAMES.length);
    this.frame[k] = -1;
    this.under[k] = st === SHIP_DAMAGE_HEAVY && c % SHIP_SMOKE_UNDERLIT_EVERY === 0 ? 1 : 0;
    // 直前の玉はもう後ろへ離れている: その間を埋めるだけ、離れた向きへ伸ばす（走る艦の煙が 1 本の筋につながる。離れた玉の列は、海の上の染みか足跡に見えた）
    const b = this.prev[i]!;
    this.prev[i] = k;
    const gx = b >= 0 && this.owner[b] === i && this.age[b]! < SHIP_SMOKE_JOIN_S ? x - this.px[b]! : 0;
    const gy = gx !== 0 ? y - this.py[b]! : 0;
    const long = Math.min(SHIP_SMOKE_STRETCH[st]!, Math.sqrt(gx * gx + gy * gy) / (1.5 * this.r0[k]!));
    this.long[k] = Math.max(1, long);
    const turn = this.under[k] === 1 ? Math.PI : long > 1.2 ? Math.atan2(gy, gx) : 0;
    this.puffs[k]!.setRotation((smokeHash01(n + 6) - 0.5) * (long > 1.2 ? 0.3 : 1) + turn).setFlipX(smokeHash01(n + 9) < 0.5); // 上からの光で描いた玉＝大きくは回さない（v0.13.16）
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
      const a0 = smokeAlpha(u, SHIP_SMOKE_ALPHA[st]!) * Math.max(0, 1 - this.hidden[k]! / SHIP_SMOKE_HIDE_S);
      if (a0 <= 0) {
        this.age[k] = Infinity;
        if (img.visible) img.setVisible(false);
        continue;
      }
      const r = smokeRadius(u, this.r0[k]!, this.r1[k]!);
      // 持ち主の船体の縁から外へどれだけ離れたか（船幅で割った割合。0 以下は船体の上）
      const h = this.ships[this.owner[k]!]!.sprite;
      const s = Math.sin(h.rotation);
      const c = Math.cos(h.rotation);
      const dx = this.px[k]! - h.x;
      const dy = this.py[k]! - h.y;
      const side = dx * c + dy * s;
      const B = h.displayWidth;
      const off = (Math.max(Math.abs(side) - B / 2, Math.abs(dx * s - dy * c) - h.displayHeight / 2) - r * 0.35) / (B * SHIP_SMOKE_CLEAR_BEAMS);
      const f = off <= 0 ? 0 : off >= 1 ? 1 : off * off * (3 - 2 * off);
      const a = a0 * (SHIP_SMOKE_OVER_DECK + (1 - SHIP_SMOKE_OVER_DECK) * f);
      if (f < 1 && vis[this.owner[k]!] === SMOKE_OWNER_SHOWN) {
        const lee = WX * c + WY * s; // 風の舷向きの成分（風下の舷が ＋）
        const push = SHIP_SMOKE_PUSH_MPS * (1 - Math.abs(lee)) * (1 - f) * (lee >= 0 ? 1 : -1) * realDt;
        this.px[k] = this.px[k]! + c * push;
        this.py[k] = this.py[k]! + s * push;
      }
      this.px[k] = this.px[k]! + this.vx[k]! * realDt;
      this.py[k] = this.py[k]! + this.vy[k]! * realDt;
      const tints = this.under[k] === 1 ? SHIP_SMOKE_UNDERLIT_TINTS : SHIP_SMOKE_TINTS[st]!;
      const step = Math.min(tints.length - 1, Math.floor(u / SHIP_SMOKE_TINT_STEP));
      if (step !== this.tint[k]) {
        this.tint[k] = step;
        img.setTint(tints[step]!);
      }
      const fr = smokeFrame(SHIP_SMOKE_FROM[st]! + (1 - SHIP_SMOKE_FROM[st]!) * u);
      if (fr !== this.frame[k]) {
        this.frame[k] = fr;
        img.setFrame(SMOKE_FRAMES[this.form[k]!]![fr]!, false, false);
      }
      const seen = this.view === null || this.view.count(this.px[k]!, this.py[k]!, r); // 画面の外の玉は隠す（年は進む）
      img.setPosition(this.px[k]!, this.py[k]!).setScale(r * SMOKE_PER_M * (1 + (this.long[k]! - 1) * (1 - u) * (1 - u)), r * SMOKE_PER_M).setAlpha(a);
      img.rotation += this.spin[k]! * realDt;
      if (seen !== img.visible) img.setVisible(seen);
    }
  }

  destroy(): void {
    for (const g of this.puffs) g.destroy();
    this.puffs.length = 0;
  }
}
