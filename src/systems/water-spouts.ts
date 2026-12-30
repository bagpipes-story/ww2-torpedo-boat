// 水柱の枠の集まり（主砲・爆弾の外れの白い柱・魚雷の命中の煤けた柱・小口径の細い飛沫・発射の飛沫。船体への命中は火の絵＝systems/fire-kit）。1 つの集まりに層が 2 枚: 上（柱と霧。艦艇の上）と下（水面の泡の輪と衝撃のうねり。艦艇の下）。
// こま送りの絵（tex-water-flip）の隣り合う 2 こまを重ねて滑らかに進める。上へ伸びる絵は画面の上向き（高さをずらして見せる今までの約束）。
// 崩れた後の霧は火の束の煙の玉（systems/smoke-quads）を、どの煙とも同じ風で流す。
// §7: 確保は constructor だけ。play・update・描く口は数を書くだけ。乱数は絵だけ。
import type Phaser from 'phaser';
import { ensureFxArt } from '../assets/fx-art-queue';
import { FLIP_PLACES } from '../assets/water-art';
import { COLUMN_ART, SURGE_LIFE_S } from '../assets/water-column-shape';
import { COLUMN_TOPS } from '../assets/water-flip-shape';
import { WIND_DEG, WIND_MPS } from '../config/fire-art-config';
import { FX_DEPTH } from '../config/fx-depth-config';
import { COLUMN_BASE_SHARE, FLIP_SHEET, FLIP_TEX_H, FLIP_TEX_W, HULL_STRETCH, MIST_WIND, SPOUT_AGE_POW, SPOUT_ART, SPOUT_CLEAR_M, SPOUT_VEIL, WATER_FLIP_KEY, type FlipName, type SpoutKind } from '../config/water-art-config';
import { SeededRng } from '../core/rng';
import { hullAt, hullsOf } from './hull-near';
import type { HullWater } from './hull-water';
import { addQuadLayer, glTextureOf } from './quad-layer';
import { packTint, type QuadPen } from './quad-pen';
import { SMOKE_FORMS, SmokeQuads } from './smoke-quads';

/** 霧が出る柱の年（寿命の割合） */
const MIST_FROM = 0.34;
const KINDS: readonly SpoutKind[] = ['torp', 'column', 'spout', 'launch', 'dud'];
const MX = Math.sin((WIND_DEG * Math.PI) / 180) * WIND_MPS * MIST_WIND;
const MY = -Math.cos((WIND_DEG * Math.PI) / 180) * WIND_MPS * MIST_WIND;

/** こま（小数）を 2 枚重ねて描く。x・y は枠の中心、w は幅、h は高さ */
export function drawFlip(pen: QuadPen, name: FlipName, at: number, x: number, y: number, w: number, h: number, cos: number, sin: number, rgb: number, alpha: number): void {
  const s = FLIP_SHEET[name];
  const f = at < 0 ? 0 : at > s.n - 1 ? s.n - 1 : at;
  const i = Math.floor(f);
  const r = f - i;
  frame(pen, name, i, x, y, w, h, cos, sin, packTint(rgb, alpha * Math.min(1, 2 - 2 * r)));
  if (r > 0.01 && i + 1 < s.n) frame(pen, name, i + 1, x, y, w, h, cos, sin, packTint(rgb, alpha * Math.min(1, 2 * r)));
}

/** 柱のこまを 2 枚重ねて描く（yb は水面の高さ）: 2 枚の頂を今の高さにそろえて伸び縮みさせる＝伸びる途中で頂が二重に見えない */
function drawColumn(pen: QuadPen, name: 'torp' | 'column' | 'spout', at: number, x: number, yb: number, w: number, h: number, flip: boolean, alpha: number): void {
  const n = FLIP_SHEET[name].n;
  const top = COLUMN_TOPS[name];
  const f = at < 0 ? 0 : at > n - 1 ? n - 1 : at;
  const i = Math.floor(f);
  const j = Math.min(n - 1, i + 1);
  const r = f - i;
  const T = top[i]! + (top[j]! - top[i]!) * r;
  for (let k = i; k <= j; k++) {
    const a = k === i ? Math.min(1, 2 - 2 * r) : Math.min(1, 2 * r);
    if (a < 0.01) continue;
    const s = Math.min(1.8, Math.max(0.55, T / Math.max(0.02, top[k]!)));
    frame(pen, name, k, x, yb - h * s * (0.5 - COLUMN_BASE_SHARE), w, h * s, 1, 0, packTint(0xffffff, a * alpha), flip);
  }
}

function frame(pen: QuadPen, name: FlipName, i: number, x: number, y: number, w: number, h: number, cos: number, sin: number, tint: number, flip = false): void {
  const s = FLIP_SHEET[name];
  const P = FLIP_PLACES[name];
  const u0 = (P[i * 2]! + 0.5) / FLIP_TEX_W;
  const v0 = (P[i * 2 + 1]! + 0.5) / FLIP_TEX_H;
  const u1 = u0 + (s.w - 1) / FLIP_TEX_W;
  const v1 = v0 + (s.h - 1) / FLIP_TEX_H;
  pen.sprite(x, y, w, h, cos, sin, flip ? u1 : u0, v0, flip ? u0 : u1, v1, tint);
}

export class WaterSpouts {
  private readonly above: Phaser.GameObjects.Image;
  private readonly below: Phaser.GameObjects.Image;
  private readonly kind: Uint8Array;
  private readonly age: Float32Array;
  private readonly x: Float32Array;
  private readonly y: Float32Array;
  /** 柱の高さ m */
  private readonly tall: Float32Array;
  /** 横幅の倍と進む速さの倍・左右の裏返し（1 本ごとに違う＝同じ噴き上がりが並ばない。光はほぼ真上から） */
  private readonly fat: Float32Array;
  private readonly pace: Float32Array;
  private readonly mirror: Uint8Array;
  /** 泡の輪と根元の波の向き（cos・sin。船体に当たった柱は船体に沿う）と、船体に沿うか */
  private readonly rc: Float32Array;
  private readonly rs: Float32Array;
  private readonly hull: Uint8Array;
  private readonly rng: SeededRng;
  private next = 0;
  private live = 0;

  constructor(private readonly scene: Phaser.Scene, readonly slots: number, depth: number, artSeed: number) {
    ensureFxArt(scene);
    const ART_SEED = artSeed;
    this.rng = new SeededRng(ART_SEED);
    this.kind = new Uint8Array(slots);
    this.age = new Float32Array(slots).fill(Infinity);
    this.x = new Float32Array(slots);
    this.y = new Float32Array(slots);
    this.tall = new Float32Array(slots);
    this.fat = new Float32Array(slots).fill(1);
    this.pace = new Float32Array(slots).fill(1);
    this.rc = new Float32Array(slots).fill(1);
    this.rs = new Float32Array(slots);
    this.mirror = new Uint8Array(slots);
    this.hull = new Uint8Array(slots);
    const tex = glTextureOf(scene, WATER_FLIP_KEY);
    this.below = addQuadLayer(scene, FX_DEPTH.ripple, (pen) => {
      if (tex === null || this.live === 0) return;
      pen.use(tex);
      for (let i = 0; i < this.slots; i++) if (this.age[i] !== Infinity) this.drawBelow(pen, i);
    });
    const smoke = new SmokeQuads(scene);
    this.above = addQuadLayer(scene, depth, (pen) => {
      if (tex === null || this.live === 0) return;
      pen.use(tex);
      let mist = 0;
      for (let i = 0; i < this.slots; i++) if (this.age[i] !== Infinity) mist += this.drawAbove(pen, i);
      if (mist === 0 || smoke.tex === null) return;
      smoke.use(pen); // 霧は柱をみな描いた後にまとめて（絵の貼り替えは 1 回）
      for (let i = 0; i < this.slots; i++) if (this.age[i] !== Infinity) this.drawMist(pen, smoke, i);
    });
  }

  /** 1 本立てる（tall は柱の高さ m） */
  play(kind: SpoutKind, x: number, y: number, tall: number): void {
    const i = this.next;
    this.next = (i + 1) % this.slots;
    if (this.age[i] === Infinity) this.live++;
    this.kind[i] = KINDS.indexOf(kind);
    this.age[i] = 0;
    this.x[i] = x;
    this.y[i] = y;
    this.tall[i] = tall * this.rng.nextRange(0.92, 1.1);
    this.fat[i] = this.rng.nextRange(0.82, 1.2);
    this.pace[i] = this.rng.nextRange(0.98, 1.12);
    this.mirror[i] = this.rng.next() < 0.5 ? 1 : 0;
    const a = this.rng.next() * Math.PI * 2;
    this.rc[i] = Math.cos(a);
    this.rs[i] = Math.sin(a);
    const h = hullAt(this.scene, x, y);
    const struck = kind === 'torp' || kind === 'dud'; // 船体に当たった魚雷（爆発・不発）は当たった舷側から
    this.hull[i] = h && struck ? 1 : 0;
    if (!struck) {
      if (h && kind !== 'launch') this.beside(i, h, x, y); // 外れの柱は甲板から立たない（絵の艦は本当の 2 倍の大きさ＝すぐ脇の弾が絵の中に落ちる）
      return;
    }
    if (!h) {
      this.rc[i] = Math.cos(a * 0.06); // 海の上で爆発した魚雷: 根元の波は横長のまま（縦長に立つと柱と離れて見える）
      this.rs[i] = Math.sin(a * 0.06);
      return;
    }
    // 船体に当たった: 柱は当たった側の舷側の水際から立つ（真ん中なら画面の下の側＝船体の手前）
    this.rc[i] = h.fx;
    this.rs[i] = h.fy;
    const q = (x - h.x) * -h.fy + (y - h.y) * h.fx;
    const side = Math.abs(q) > h.beam * 0.06 ? Math.sign(q) : h.fx >= 0 ? 1 : -1;
    const out = side * h.beam * 0.46 - q;
    this.x[i] = x - h.fy * out;
    this.y[i] = y + h.fx * out;
  }

  /** 船体の絵の中に落ちた外れ弾の柱を、近い方の舷のすぐ外へ寄せる（音と世界の着弾の点は元のまま） */
  private beside(i: number, h: HullWater, x: number, y: number): void {
    const q = (x - h.x) * -h.fy + (y - h.y) * h.fx;
    const out = (q < 0 ? -1 : 1) * (h.beam * 0.5 + SPOUT_CLEAR_M);
    if (Math.abs(q) >= Math.abs(out)) return;
    this.x[i] = x - h.fy * (out - q);
    this.y[i] = y + h.fx * (out - q);
  }

  /** 小さな艇の絵が柱の後ろに隠れる時の薄さ（柱の真ん中に近いほど薄い）: 集中砲火の中でも自分の艇を見失わない */
  private veil(i: number, w: number, H: number): number {
    const list = hullsOf(this.scene);
    let least = 1;
    for (let q = 0; q < list.length; q++) {
      const h = list[q]!;
      if (!h.art.planes || h.alpha <= 0) continue;
      const dy = this.y[i]! - h.y; // 柱は画面の上へ立つ
      if (dy < -h.beam || dy > H + h.beam) continue;
      const d = Math.abs(h.x - this.x[i]!) / (w * 0.32 + h.len * 0.5);
      if (d < 1) least = Math.min(least, SPOUT_VEIL + (1 - SPOUT_VEIL) * d * d);
    }
    return least;
  }

  update(realDt: number): void {
    if (this.live === 0) return;
    for (let i = 0; i < this.slots; i++) {
      const a0 = this.age[i]!;
      if (a0 === Infinity) continue;
      const a = a0 + realDt;
      const k = SPOUT_ART[KINDS[this.kind[i]!]!];
      if (a >= Math.max(k.lifeS, k.foamS)) {
        this.age[i] = Infinity;
        this.live--;
        continue;
      }
      this.age[i] = a;
    }
  }

  private drawBelow(pen: QuadPen, i: number): void {
    const k = SPOUT_ART[KINDS[this.kind[i]!]!];
    const a = this.age[i]!;
    const H = this.tall[i]!;
    const x = this.x[i]!;
    const y = this.y[i]!;
    const R = H * k.foamR;
    if (R <= 0 || !pen.near(x, y, R * 1.3)) return;
    if (a < k.rippleS) {
      const t = a / k.rippleS;
      const r = R * (0.35 + 1.05 * (1 - (1 - t) * (1 - t)));
      drawFlip(pen, 'ripple', 0, x, y, r * 2, r * 2, this.rs[i]!, -this.rc[i]!, 0xffffff, 0.24 * Math.min(1, a / 0.08) * (1 - t) * (1 - t * 0.4));
    }
    if (a < k.foamS) {
      const t = a / k.foamS;
      const long = this.hull[i] ? HULL_STRETCH[0] : 1;
      const short = this.hull[i] ? HULL_STRETCH[1] : 1;
      drawFlip(pen, 'foam', Math.pow(t, 0.72) * (FLIP_SHEET.foam.n - 1), x, y, R * 2 * long, R * 2 * short, this.rc[i]!, this.rs[i]!, k.foamTint, k.foamA * Math.min(1, a / 0.1));
    }
  }

  /** 柱。戻りは、霧の残る柱なら 1 */
  private drawAbove(pen: QuadPen, i: number): number {
    const k = SPOUT_ART[KINDS[this.kind[i]!]!];
    const a = this.age[i]!;
    if (a >= k.lifeS) return 0;
    const H = this.tall[i]!;
    const x = this.x[i]!;
    const y = this.y[i]!;
    if (!pen.near(x, y - H * 0.5, H)) return 0;
    const s = FLIP_SHEET[k.sheet];
    const h = H / ((1 - COLUMN_BASE_SHARE) * 0.9); // 枠の高さ m（中の頂が H に届く）
    const w = ((h * s.w) / s.h) * COLUMN_ART[k.sheet].wide;
    const veil = this.veil(i, w, H);
    if (k.surgeR > 0 && a < SURGE_LIFE_S) { // 根元の波は柱の後ろ・船体の縁の上
      const L = H * k.surgeR;
      const g = FLIP_SHEET.surge;
      const near = this.hull[i] ? HULL_STRETCH[0] : 1;
      drawFlip(pen, 'surge', Math.pow(a / SURGE_LIFE_S, 1 / 1.5) * g.n - 0.4, x, y, L * 2 * near, (L * 2 * g.h) / g.w, this.rc[i]!, this.rs[i]!, 0xffffff, 0.94 * veil);
    }
    const f = Math.pow(Math.min(1, (a / k.lifeS) * this.pace[i]!), SPOUT_AGE_POW) * s.n - 0.35;
    drawColumn(pen, k.sheet, f, x, y, this.fat[i]! * w * k.wide, h, this.mirror[i] === 1, veil);
    return k.mistA > 0 && a > k.lifeS * MIST_FROM ? 1 : 0;
  }

  /** 崩れた後に残って風下へ流れる霧（2 玉） */
  private drawMist(pen: QuadPen, smoke: SmokeQuads, i: number): void {
    const k = SPOUT_ART[KINDS[this.kind[i]!]!];
    const from = k.lifeS * MIST_FROM;
    const a = this.age[i]! - from;
    if (k.mistA <= 0 || a <= 0 || this.age[i]! >= k.lifeS) return;
    const t = a / (k.lifeS - from);
    const H = this.tall[i]!;
    const r = H * (0.16 + 0.16 * t);
    const alpha = k.mistA * Math.sin(Math.PI * Math.min(1, t));
    for (let q = 0; q < 2; q++) {
      const side = q === 0 ? -1 : 1;
      smoke.draw(pen, (i + q) % SMOKE_FORMS, 2 + 5 * t, this.x[i]! + MX * a + side * H * 0.09, this.y[i]! + MY * a - H * (0.2 - 0.1 * t + 0.07 * q), r * (1 - 0.2 * q), 1, 0, side > 0, k.mistTint, alpha);
    }
  }

  destroy(): void {
    this.above.destroy();
    this.below.destroy();
  }
}
