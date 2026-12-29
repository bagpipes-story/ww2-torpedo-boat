// 陸の部品（v0.13.17。Phaser にも canvas にも依らない）: 樹冠・椰子・岩の小さな絵を、要る切れを焼く直前に種類ごとに 1 回だけ作る（形違い 1 つごとに yield）。
// 形は assets/land-kit-shape、色と大きさは config/land-kit-config。粗い段は手前の段の絵を縮めた物（同じ木が同じ形に見える）。
import { LAND_PIECES, PIECE_AMBIENT, PIECE_DIRECT, PIECE_SHADOW_REACH, PIECE_SIZE, type PieceId, type PieceSpec } from '../config/land-kit-config';
import type { LandRgb } from '../config/land-palette-config';
import { MOON_DIR } from '../config/relief-art-config';
import { SeededRng } from '../core/rng';
import { crown, fronds } from './land-kit-shape';
import { lerp } from './land-noise';
import { shrinkSprite, spriteOf, type LandSprite } from './land-sprite';

/** 部品 1 種の形違い: 絵と、葉の先までの半径 m */
export interface LandPiece { readonly sprites: readonly LandSprite[]; readonly rM: readonly number[] }

const sizeOf = (k: number): number => PIECE_SIZE[0] + (PIECE_SIZE[1] - PIECE_SIZE[0]) * ((k * 0.618) % 1);
/** 形違い v の、葉の先までの半径 m */
export const pieceRadius = (id: PieceId, v: number): number => LAND_PIECES[id].r * sizeOf(v);
const NO_TINT: LandRgb = [255, 255, 255];

export class LandKit {
  private readonly full = new Map<string, LandPiece>();
  private readonly small = new Map<string, LandPiece>();

  /** px は手前の段の 1 m あたりの px */
  constructor(private readonly px: number, private readonly seed: number) {}

  private static key(id: PieceId, s: number, leaf: LandRgb): string { return `${id}.${s}.${leaf.join('.')}`; }
  /** 用意した部品（need の後） */
  get(id: PieceId, s: number, leaf: LandRgb = NO_TINT): LandPiece {
    return (s === this.px ? this.full : this.small).get(LandKit.key(id, s, leaf))!;
  }

  /** ids を解像度 s で用意する（ある物は作らない） */
  *need(ids: Iterable<PieceId>, s: number, leaf: LandRgb = NO_TINT): Generator<void> {
    for (const id of ids) {
      const fk = LandKit.key(id, this.px, leaf);
      let f = this.full.get(fk);
      if (!f) {
        const spec = LAND_PIECES[id], sprites: LandSprite[] = [], rM: number[] = [];
        const rng = new SeededRng(this.seed + id.length * 131 + id.charCodeAt(0) * 7 + id.charCodeAt(id.length - 1));
        for (let k = 0; k < spec.variants; k++) {
          sprites.push(yield* paint(spec, this.px, k, rng, leaf));
          rM.push(spec.r * sizeOf(k));
          yield;
        }
        this.full.set(fk, (f = { sprites, rM }));
      }
      if (s === this.px) continue;
      const sk = LandKit.key(id, s, leaf);
      if (this.small.has(sk)) continue;
      const sprites: LandSprite[] = [];
      for (const q of f.sprites) { sprites.push(shrinkSprite(q, s / this.px)); yield; }
      this.small.set(sk, { sprites, rM: f.rM });
    }
  }
}

function* paint(spec: PieceSpec, s: number, k: number, rng: SeededRng, leaf: LandRgb): Generator<void, LandSprite> {
  const R = spec.r * s * sizeOf(k);
  const reach = spec.reach ?? PIECE_SHADOW_REACH;
  const n = Math.ceil(R * (2.2 + 1.7 * reach[1])) + 6; // 右下へ伸びる影が収まる升（木の中心は升の真ん中）
  const ht = new Float32Array(n * n), cov = new Float32Array(n * n), tone = new Float32Array(n * n).fill(1);
  if (spec.kind === 'crown' || spec.kind === 'rock') yield* crown(spec, R, n, rng, ht, cov, tone);
  else fronds(spec, R, n, rng, ht, cov, tone);
  yield;
  const m = rng.next(), hue = rng.nextRange(-0.05, 0.05);
  const c: LandRgb = [lerp(spec.a[0], spec.b[0], m) * (1 + hue) * (leaf[0] / 255), lerp(spec.a[1], spec.b[1], m) * (leaf[1] / 255), lerp(spec.a[2], spec.b[2], m) * (1 - hue) * (leaf[2] / 255)];
  const px = new Uint8ClampedArray(n * n * 4);
  yield* lightRelief(px, n, n, ht, cov, (o) => tone[o]! * (spec.kind === 'rock' ? 1.3 : 1), c);
  return yield* spriteOf(n, n, px, cov, [R * reach[0], R * reach[1]]);
}

/** 高さ ht（px）から月の光で明暗を付けて px へ。rgb は 1 色か、画素ごとの色 */
export function* lightRelief(px: Uint8ClampedArray, w: number, h: number, ht: Float32Array, cov: Float32Array, gain: (o: number) => number, rgb: LandRgb | Float32Array): Generator<void> {
  const [lx, ly, lz] = MOON_DIR;
  const flat = rgb instanceof Float32Array;
  const each = Math.max(8, Math.floor(16000 / w));
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (x === 0 && y % each === each - 1) yield;
    const o = y * w + x;
    if (cov[o]! <= 0) continue;
    const z = ht[o]!;
    const at = (q: number, inside: boolean): number => (inside && cov[q]! > 0 ? ht[q]! : z * 0.55);
    const gx = Math.max(-1.7, Math.min(1.7, (at(o + 1, x < w - 1) - at(o - 1, x > 0)) / 2)), gy = Math.max(-1.7, Math.min(1.7, (at(o + w, y < h - 1) - at(o - w, y > 0)) / 2));
    const nl = Math.max(0, (-gx * lx - gy * ly + lz) / Math.sqrt(1 + gx * gx + gy * gy));
    const k = gain(o) * (PIECE_AMBIENT + PIECE_DIRECT * nl);
    const hi = Math.max(0, nl - 0.66) * 0.7; // 一番明るい所は月の色へ
    const i = o * 4, c = flat ? o * 3 : 0;
    px[i] = rgb[c]! * k + 70 * hi;
    px[i + 1] = rgb[c + 1]! * k + 76 * hi;
    px[i + 2] = rgb[c + 2]! * k * (1.12 - 0.12 * nl) + 70 * hi;
    px[i + 3] = 255 * cov[o]!;
  }
}
