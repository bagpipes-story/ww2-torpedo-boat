// 雷跡の絵: 魚雷ごとに通った点（WAKE_DOT_SPACING_M おき。置く所は今までの雷跡の点と同じ）をつなぎ、泡の筋を引く。魚雷のすぐ後ろは明るい黄、4〜5 秒で海の色に溶け、古い所は揺れて切れ切れになる
// ＝引いた画面でも目は黄の頭に行き、見越しは直前の数秒の筋で読める（前は 25 秒の一定の線が何十本も重なり、針金の網に見えた）。終わった魚雷の筋はすぐ薄れる。
// 魚雷が水に入った所には白い飛沫と泡。任務の systems/torpedo-tracks と殴り込みの systems/raid-torpedo-view が、魚雷の状態を読んで同じ物を使う（follow）。
// §7: 確保は constructor だけ（全部の点を 1 列に・枠ごとに輪）。
import type Phaser from 'phaser';
import { ensureFxArt } from '../assets/fx-art-queue';
import { mixRgb } from '../assets/sea-shape';
import { FLIP_PLACES } from '../assets/water-art';
import { ADD_DEPTH_STEP } from '../config/fx-art-config';
import { FX_DEPTH } from '../config/fx-depth-config';
import { DEPTH } from '../config/game-config';
import { WAKE_DOT_LIFETIME_S, WAKE_DOT_SPACING_M } from '../config/ui-config';
import {
  ART_SEED_WATER, FLIP_SHEET, FLIP_TEX_H, FLIP_TEX_W, LANCE_CORE_TINT, LANCE_HALO_TINT, LANCE_TRACK, LANCE_TRACK_TINT, LAUNCH_TALL_M, stripU, TORP_CORE_M, TORP_CORE_PX, TORP_CORE_TINT, TORP_HALO_M, TORP_HALO_PX,
  TORP_HALO_TINT, TRACK_ALPHA, TRACK_BREAK_S, TRACK_CAP, TRACK_END_S, TRACK_FADE_S, TRACK_GAP_S, TRACK_HOT_M, TRACK_MIN_PX, TRACK_MIN_S, TRACK_REST, TRACK_SPREAD_S, TRACK_SWAY_M, TRACK_TINTS, TRACK_W, WATER_FLIP_KEY,
  WATER_STRIP_KEY,
} from '../config/water-art-config';
import type { TorpedoState } from '../core/torpedo';
import { addQuadLayer, glTextureOf } from './quad-layer';
import { packTint, type QuadPen } from './quad-pen';
import { WaterSpouts } from './water-spouts';

const COLS = 6; // x・y・横の向き nx・ny・時刻・走った距離
const [N0, N1] = stripU('track');
const [P0, P1] = stripU('plume'); // 古い泡と九三式の淡い跡: 縁のほどけた柔らかい筋（切れ切れの泡の絵を貼ると点線に見えた。途切れは濃さのむらで見せる）
const V_PER_M = 1 / 210;
const SHADES = 12;
/** 色の段（毎フレーム混ぜない）: 魚雷からの距離 → 黄から泡の白・時刻 → 海になじんだ色 */
const HOT = Array.from({ length: SHADES + 1 }, (_, i) => mixRgb(TRACK_TINTS[0], TRACK_TINTS[1], i / SHADES));
const COLD = Array.from({ length: SHADES + 1 }, (_, i) => mixRgb(TRACK_TINTS[1], TRACK_TINTS[2], i / SHADES));
const step = (a: number, b: number, x: number): number => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

export class TorpedoTrack {
  private readonly layer: Phaser.GameObjects.Image;
  private readonly entry: WaterSpouts;
  private readonly pts: Float32Array;
  private readonly head: Int32Array;
  private readonly count: Int32Array;
  /** 走っている魚雷の今の点（0＝いない） */
  private readonly live: Uint8Array;
  private readonly hx: Float32Array;
  private readonly hy: Float32Array;
  private readonly hnx: Float32Array;
  private readonly hny: Float32Array;
  /** 走った距離 m・次に点を置く距離・前のフレームの距離（減れば撃ち直した枠） */
  private readonly run: Float32Array;
  /** 魚雷が終わった時刻（走っている間は Infinity） */
  private readonly over: Float32Array;
  private readonly nextM: Float64Array;
  private readonly lastM: Float64Array; // 丸めない（同じ距離のフレームを「減った」と読まない）
  private readonly dim: number;
  private clock = 0;

  constructor(scene: Phaser.Scene, private readonly n: number, alphaMul = 1, private readonly enemy = false) {
    ensureFxArt(scene);
    this.dim = enemy ? Math.min(LANCE_TRACK, alphaMul) : alphaMul;
    this.pts = new Float32Array(n * TRACK_CAP * COLS);
    this.head = new Int32Array(n);
    this.count = new Int32Array(n);
    this.live = new Uint8Array(n);
    this.hx = new Float32Array(n);
    this.hy = new Float32Array(n);
    this.hnx = new Float32Array(n);
    this.hny = new Float32Array(n);
    this.run = new Float32Array(n);
    this.over = new Float32Array(n).fill(Infinity);
    this.nextM = new Float64Array(n);
    this.lastM = new Float64Array(n).fill(Infinity);
    const strip = glTextureOf(scene, WATER_STRIP_KEY);
    const flip = glTextureOf(scene, WATER_FLIP_KEY);
    this.layer = addQuadLayer(scene, FX_DEPTH.track, (pen) => {
      if (strip === null) return;
      pen.use(strip);
      for (let i = 0; i < this.n; i++) if (this.count[i]! > 0) {
        this.draw(pen, i, true);
        if (!this.enemy) this.draw(pen, i, false);
      }
      pen.use(flip);
      for (let i = 0; i < this.n; i++) if (this.live[i]) this.glow(pen, i);
    });
    this.entry = new WaterSpouts(scene, Math.min(16, Math.max(4, n)), DEPTH.torpedo + ADD_DEPTH_STEP, ART_SEED_WATER + 41);
  }

  /** 毎フレーム: 魚雷の状態を読んで筋を伸ばす（ended は夜が終わった＝走っている物を止める） */
  follow(ts: readonly TorpedoState[], ended: boolean, realDt: number): void {
    for (let i = 0; i < ts.length; i++) {
      const t = ts[i]!;
      const on = t.active && !ended;
      this.at(i, on, t.x, t.y, t.headingDeg);
      if (!on) {
        this.lastM[i] = Infinity;
        continue;
      }
      if (t.runM < this.lastM[i]!) this.launch(i, t.x, t.y); // 新しい魚雷（前のフレームは空きか別の魚雷）
      this.lastM[i] = t.runM;
      this.run[i] = t.runM;
      if (t.runM < this.nextM[i]!) continue;
      this.mark(i, t.x, t.y, t.headingDeg);
      this.nextM[i] = t.runM + WAKE_DOT_SPACING_M;
    }
    this.update(realDt);
  }

  /** 枠 i の魚雷が水に入った（前の魚雷の筋は消える＝枠の撃ち直しは射程の終わりの後） */
  private launch(i: number, x: number, y: number): void {
    this.count[i] = 0;
    this.head[i] = 0;
    this.nextM[i] = 0;
    this.entry.play('launch', x, y, LAUNCH_TALL_M);
  }

  /** 通った点を覚える */
  private mark(i: number, x: number, y: number, headingDeg: number): void {
    const a = (headingDeg * Math.PI) / 180;
    const k = (i * TRACK_CAP + this.head[i]!) * COLS;
    const p = this.pts;
    p[k] = x;
    p[k + 1] = y;
    p[k + 2] = Math.cos(a);
    p[k + 3] = Math.sin(a);
    p[k + 4] = this.clock;
    p[k + 5] = this.run[i]!;
    this.head[i] = (this.head[i]! + 1) % TRACK_CAP;
    if (this.count[i]! < TRACK_CAP) this.count[i] = this.count[i]! + 1;
  }

  /** 走っている魚雷の今の位置（いなければ on = false。筋は残ってすぐ薄れる） */
  private at(i: number, on: boolean, x: number, y: number, headingDeg: number): void {
    if (!on && this.live[i]) this.over[i] = this.clock;
    this.live[i] = on ? 1 : 0;
    if (!on) return;
    this.over[i] = Infinity;
    const a = (headingDeg * Math.PI) / 180;
    this.hx[i] = x;
    this.hy[i] = y;
    this.hnx[i] = Math.cos(a);
    this.hny[i] = Math.sin(a);
  }

  private update(realDt: number): void {
    this.clock += realDt;
    this.entry.update(realDt);
  }

  /** 1 本の筋。old＝切れ切れの泡（下に敷く）・そうでなければ新しい泡 */
  private draw(pen: QuadPen, i: number, old: boolean): void {
    const end = this.over[i] === Infinity ? 1 : 1 - (this.clock - this.over[i]!) / TRACK_END_S;
    if (end <= 0) {
      this.count[i] = 0;
      return;
    }
    const c = this.count[i]!;
    const p = this.pts;
    const least = TRACK_MIN_PX / pen.scale / 2;
    const skip = pen.scale < 0.7 ? 2 : 1;
    const run = this.run[i]!;
    const a = this.dim * TRACK_ALPHA * end;
    const q = i * 1.7;
    pen.cut();
    if (this.live[i]) this.line(pen, q, old, this.hx[i]!, this.hy[i]!, this.hnx[i]!, this.hny[i]!, 0, run, 0, least, a);
    for (let j = 0; j < c; j += skip) {
      const k = (i * TRACK_CAP + ((this.head[i]! - 1 - j + TRACK_CAP * 2) % TRACK_CAP)) * COLS;
      const age = this.clock - p[k + 4]!;
      if (age >= (old ? WAKE_DOT_LIFETIME_S : TRACK_BREAK_S[1] + 1)) break;
      this.line(pen, q, old, p[k]!, p[k + 1]!, p[k + 2]!, p[k + 3]!, age, p[k + 5]!, run - p[k + 5]!, least, a);
    }
  }

  private line(pen: QuadPen, q: number, old: boolean, x: number, y: number, nx: number, ny: number, age: number, run: number, back: number, least: number, strong: number): void {
    const g = Math.min(1, age / TRACK_SPREAD_S);
    const w = Math.max(least * Math.min(1, Math.max(0, TRACK_MIN_S + 1.5 - age)), (TRACK_W[0] + (TRACK_W[1] - TRACK_W[0]) * Math.sqrt(g)) / 2);
    const left = 1 - age / WAKE_DOT_LIFETIME_S;
    const turn = step(TRACK_BREAK_S[0], TRACK_BREAK_S[1], age);
    let a = strong * left * (TRACK_REST + (1 - TRACK_REST) * Math.exp(-age / TRACK_FADE_S));
    if (!this.enemy && old) {
      const n = 0.5 + 0.3 * Math.sin(run * 0.037 + 1.3) + 0.2 * Math.sin(run * 0.091 + run * run * 1e-6); // 途切れのむら（走った距離で決まる＝海に置かれたまま）
      const gone = 0.3 * step(TRACK_GAP_S[0] - 3, TRACK_GAP_S[0], age) + 0.4 * step(TRACK_GAP_S[0], TRACK_GAP_S[1], age);
      a *= 1.35 * turn * step(gone - 0.12, gone + 0.12, n + 0.001);
    } else if (!old) a *= 1 - turn;
    const hot = back < TRACK_HOT_M[1] && !this.enemy;
    const rgb = this.enemy ? LANCE_TRACK_TINT : hot ? HOT[Math.round(SHADES * step(TRACK_HOT_M[0], TRACK_HOT_M[1], back))]! : COLD[Math.round(SHADES * Math.min(1, age / 6))]!;
    const sway = Math.min(TRACK_SWAY_M, 0.55 * age) * (0.6 * Math.sin(run * 0.021 + q) + 0.4 * Math.sin(run * 0.057 + 2 + q * 2.3)); // 波に揺られて真っ直ぐでなくなる（扇の 4 本が同じ形にくねらないよう、1 本ごとに違う）
    const cx = x + nx * sway;
    const cy = y + ny * sway;
    const v = run * V_PER_M + q * 0.17;
    const t = packTint(rgb, a);
    pen.row(cx - nx * w, cy - ny * w, old ? P0 : N0, v, t, cx + nx * w, cy + ny * w, old ? P1 : N1, v, t);
  }

  /** 魚雷の頭の光（引いた画面でも、黄の魚雷がどこか一目で分かる。敵の九三式は赤橙） */
  private glow(pen: QuadPen, i: number): void {
    const x = this.hx[i]!;
    const y = this.hy[i]!;
    this.ball(pen, x, y, Math.max(TORP_HALO_M, TORP_HALO_PX / pen.scale), packTint(this.enemy ? LANCE_HALO_TINT : TORP_HALO_TINT, 0.62));
    this.ball(pen, x, y, Math.max(TORP_CORE_M, TORP_CORE_PX / pen.scale), packTint(this.enemy ? LANCE_CORE_TINT : TORP_CORE_TINT, 0.95));
  }

  private ball(pen: QuadPen, x: number, y: number, d: number, tint: number): void {
    const s = FLIP_SHEET.glow;
    const u = FLIP_PLACES.glow[0]! / FLIP_TEX_W;
    const v = FLIP_PLACES.glow[1]! / FLIP_TEX_H;
    pen.sprite(x, y, d, d, 1, 0, u, v, u + s.w / FLIP_TEX_W, v + s.h / FLIP_TEX_H, tint);
  }

  destroy(): void {
    this.layer.destroy();
    this.entry.destroy();
  }
}
