// 沈む船体の絵の写し（v0.13.16。持ち主は systems/sink-fx）: 元の船体の絵は前のまま 2 秒で縮んで消える（名札・傷みの演出が読む）ので、その上に同じ絵の写しを重ねて最後まで沈める。
// 水の上の部分（切り抜きを詰める）と、水の下に透けて見える部分（暗い青）。沈み方は 2 つ: 片側へ傾いて端から呑まれる（艇・駆逐艦・巡洋艦）／真ん中で 2 つに折れ、折れ目から呑まれて艦首が最後に残る（大きい艦と旗艦）。
// 甲板の火も一緒に沈む（呑まれる線が届いた所から消える）。
// §7: 確保は constructor だけ。start・update は書くだけ（切り抜きは Phaser の setCrop）。乱数は呼ぶ側の絵だけの rng。
import type Phaser from 'phaser';
import { FLAME_FRAMES, OIL_FRAMES } from '../assets/fire-atlas';
import { FIRE_TEX_A, FIRE_TEX_B, FLAME_BASE_Y, FLAME_BODY_PX, FLAME_LOOP_S, FLAME_N, WIND_DEG } from '../config/fire-art-config';
import {
  CAPITAL_DECK_FIRE_BEAMS, CAPITAL_FIRE_FROM_S, SINK_DECK_FIRES, SINK_DECK_FIRE_BEAMS, SINK_HOLD_S, SINK_ROLL, SINK_SPLIT_DEG, SINK_SPLIT_GAP, SINK_SPLIT_OPEN_S, SINK_SPLIT_S, SINK_SWING_DEG,
} from '../config/sink-art-config';
import { FX_DEPTH } from '../config/fx-depth-config';
import { HULL_STATIONS } from '../config/hull-water-config';
import { SHIP_BURN_TEX_KEY } from '../config/ship-damage-art-config';
import type { SeededRng } from '../core/rng';
import { hullProfile } from './hull-profile';
import { SHIP_LIGHT } from './ship-lights';
import type { SinkHull } from './sink-fx';
import type { WreckFoam } from './wreck-foam';

type Img = Phaser.GameObjects.Image;
const DEG = Math.PI / 180;
const NF = SINK_DECK_FIRES;
const ease = (u: number): number => (u <= 0 ? 0 : u >= 1 ? 1 : u * u * (3 - 2 * u));

export class SinkHullArt {
  /** 枠ごとに 2 切れ（前半・後半。折れない沈みは 1 切れ目だけ）: 水の上と水の下 */
  private readonly up: Img[] = [];
  private readonly lo: Img[] = [];
  /** 焼け跡（艦だけ。傷みの大破と同じ絵を同じ切り抜きで） */
  private readonly burnt: Img[] = [];
  private readonly hulls: (SinkHull | null)[];
  /** 水線の形（艦首からの輪切りごとの半幅の割合） */
  private readonly shape: (Float32Array | null)[];
  private readonly x: Float32Array;
  private readonly y: Float32Array;
  private readonly rot: Float32Array;
  private readonly len: Float32Array;
  private readonly beam: Float32Array;
  private readonly split: Uint8Array;
  private readonly scorch: Uint8Array;
  /** 元の船体の絵の色（味方の艇の青・傷んだ艦の暗さ） */
  private readonly tint: Uint32Array;
  /** 船尾から沈む（1）か艦首から（−1）・傾く側（±1）・折れ目（艦首からの割合） */
  private readonly end: Int8Array;
  private readonly side: Int8Array;
  private readonly crack: Float32Array;
  /** 甲板の火: 枠 × NF（艦首からの割合・右舷へ船幅の割合・直径 m・位相・今のコマ） */
  private readonly fires: Img[] = [];
  private readonly fu: Float32Array;
  private readonly fq: Float32Array;
  private readonly fd: Float32Array;
  private readonly fp: Float32Array;
  private readonly fr: Int8Array;
  private t = 0;
  /** 今の枠の、沈み始めてからの秒（put が甲板の火に使う） */
  private now = 0;

  /** foam の枠は 1 隻に 2 つ（呑まれる線 2 本） */
  constructor(private readonly scene: Phaser.Scene, private readonly slots: number, private readonly foam: WreckFoam) {
    const n = slots;
    this.hulls = new Array<SinkHull | null>(n).fill(null);
    this.shape = new Array<Float32Array | null>(n).fill(null);
    this.x = new Float32Array(n);
    this.y = new Float32Array(n);
    this.rot = new Float32Array(n);
    this.len = new Float32Array(n);
    this.beam = new Float32Array(n);
    this.split = new Uint8Array(n);
    this.scorch = new Uint8Array(n);
    this.tint = new Uint32Array(n).fill(0xffffff);
    this.end = new Int8Array(n).fill(1);
    this.side = new Int8Array(n).fill(1);
    this.crack = new Float32Array(n);
    this.fu = new Float32Array(n * NF);
    this.fq = new Float32Array(n * NF);
    this.fd = new Float32Array(n * NF);
    this.fp = new Float32Array(n * NF);
    this.fr = new Int8Array(n * NF).fill(-1);
    for (let i = 0; i < n * NF; i++) this.fires.push(scene.add.image(0, 0, FIRE_TEX_A, FLAME_FRAMES[i % FLAME_FRAMES.length]![0]).setOrigin(0.5, FLAME_BASE_Y).setRotation((WIND_DEG + ((i * 7) % 5) * 7 - 14) * DEG).setDepth(FX_DEPTH.flame).setVisible(false));
    const scorched = scene.textures?.exists(SHIP_BURN_TEX_KEY) === true;
    for (let i = 0; i < n * 2; i++) {
      if (scorched) this.burnt.push(scene.add.image(0, 0, SHIP_BURN_TEX_KEY, 'p2').setDepth(FX_DEPTH.wreck + 0.001).setVisible(false));
      this.lo.push(scene.add.image(0, 0, FIRE_TEX_B, OIL_FRAMES[0]!).setDepth(FX_DEPTH.wreckBelow).setVisible(false));
      this.up.push(scene.add.image(0, 0, FIRE_TEX_B, OIL_FRAMES[0]!).setDepth(FX_DEPTH.wreck).setPipeline(SHIP_LIGHT).setVisible(false)); // 沈む間も月と火の光を受ける
    }
  }

  start(s: number, x: number, y: number, rot: number, lenM: number, beamM: number, split: boolean, hull: SinkHull | null, rng: SeededRng, fires: number): void {
    this.x[s] = x;
    this.y[s] = y;
    this.rot[s] = rot;
    this.len[s] = lenM;
    this.beam[s] = beamM;
    this.split[s] = split ? 1 : 0;
    this.scorch[s] = fires > 1 ? 1 : 0; // 艦だけ（艇の白い甲板には掛けない）
    this.end[s] = rng.next() < 0.7 ? 1 : -1;
    this.side[s] = rng.next() < 0.5 ? 1 : -1;
    this.crack[s] = rng.nextRange(0.43, 0.55);
    this.hulls[s] = hull;
    this.shape[s] = hull?.texture ? hullProfile(this.scene, hull.texture.key) : null;
    this.tint[s] = hull?.tintTopLeft ?? 0xffffff;
    const band = split ? CAPITAL_DECK_FIRE_BEAMS : SINK_DECK_FIRE_BEAMS;
    for (let k = 0; k < NF; k++) {
      const i = s * NF + k;
      this.fu[i] = fires === 1 ? 0.55 : 0.16 + (0.68 * (k + rng.nextRange(0.15, 0.85))) / fires;
      this.fq[i] = rng.nextRange(-0.2, 0.2);
      this.fd[i] = k < fires ? beamM * rng.nextRange(band[0], band[1]) : 0;
      this.fp[i] = rng.next();
    }
    for (let k = s * 2; k < s * 2 + 2; k++) {
      this.dress(this.up[k]!, hull);
      this.dress(this.lo[k]!, hull);
    }
  }

  private dress(im: Img, hull: SinkHull | null): void {
    if (hull?.texture) im.setTexture(hull.texture.key).setOrigin(0.5, 0.5).setCrop();
    im.setVisible(false);
    // 元の絵は描かない（傾きながら縮むので、写しの後ろからはみ出して 2 隻に見えた）。見える・薄れの値はそのまま＝読む側（名札・航跡・傷み）は前と同じ
    if (hull?.texture) (hull as { cameraFilter?: number }).cameraFilter = -1;
  }

  /** 沈み始める端（1＝船尾・−1＝艦首） */
  endOf(s: number): number {
    return this.end[s]!;
  }

  /** 毎フレーム: 沈み始めてからの秒 a・沈み切る秒 T */
  update(s: number, a: number, T: number): void {
    this.now = a;
    if (this.split[s] === 1 && a >= SINK_SPLIT_S) {
      this.half(s, 0, a, T);
      this.half(s, 1, a, T);
    } else this.whole(s, a, T);
  }

  /** 片側へ傾いて端から呑まれる（折れる艦は、折れるまで傾くだけ） */
  private whole(s: number, a: number, T: number): void {
    const u = Math.max(0, (a - SINK_HOLD_S) / (T - SINK_HOLD_S));
    const p = this.split[s] === 1 ? 0 : u * u * (3 - 2 * u) * 0.35 + u * u * 0.65; // 初めはゆっくり、終わりに速く
    const roll = 1 - SINK_ROLL * Math.min(1, u * 1.25);
    const e = this.end[s]!;
    const rot = this.rot[s]! + this.side[s]! * SINK_SWING_DEG * DEG * p;
    const slip = -e * this.len[s]! * 0.1 * p; // 沈む端の方へ滑る（船尾から沈むなら船尾の向き）
    const cx = this.x[s]! + Math.sin(rot) * slip;
    const cy = this.y[s]! - Math.cos(rot) * slip;
    this.put(s, 0, e > 0 ? 0 : p, e > 0 ? 1 - p : 1, cx, cy, rot, roll, 1 - 0.5 * u, 0.5 * Math.min(1, u * 5) * (1 - u));
    if (this.split[s] === 1) return;
    this.line(s, 0, e > 0 ? 1 - p : p, cx, cy, rot, Math.min(1, u * 6), roll, e);
  }

  /** 折れた半分（k 0＝艦首の側・1＝船尾の側）: 折れ目から呑まれ、互いに反対へ回る。船尾が先・艦首が最後 */
  private half(s: number, k: number, a: number, T: number): void {
    const c = this.crack[s]!;
    const b = a - SINK_SPLIT_S;
    const span = (T - SINK_SPLIT_S) * (k === 0 ? 1 : 0.8);
    const u = Math.min(1, b / span);
    const p = Math.pow(u, 1.7);
    const u0 = k === 0 ? 0 : c + (1 - c) * p; // 残っている部分（艦首からの割合）
    const u1 = k === 0 ? c * (1 - p) : 1;
    const open = ease(b / SINK_SPLIT_OPEN_S);
    const L = this.len[s]!;
    const rot0 = this.rot[s]!;
    const rot = rot0 + (k === 0 ? 1 : -1) * this.side[s]! * SINK_SPLIT_DEG * DEG * (open + 0.5 * p);
    const mid = k === 0 ? c / 2 : (1 + c) / 2; // 回る中心（半分の真ん中）
    const out = (0.5 - mid) * L + (k === 0 ? 1 : -1) * L * SINK_SPLIT_GAP * open; // 中心から艦首への距離（折れ目が開く）
    const px = this.x[s]! + Math.sin(rot0) * out;
    const py = this.y[s]! - Math.cos(rot0) * out;
    const back = (mid - 0.5) * L;
    const cx = px + Math.sin(rot) * back;
    const cy = py - Math.cos(rot) * back;
    if (u >= 1) {
      this.up[s * 2 + k]!.setVisible(false);
      this.lo[s * 2 + k]!.setVisible(false);
      this.burnt[s * 2 + k]?.setVisible(false);
      this.foam.settle(s * 2 + k);
      for (let f = 0; f < NF; f++) if ((this.fu[s * NF + f]! < c ? 0 : 1) === k) this.fires[s * NF + f]!.setVisible(false);
      return;
    }
    this.put(s, k, u0, u1, cx, cy, rot, 1 - SINK_ROLL * 0.8 * ease(b / 5), 1 - 0.5 * u, 0.5 * Math.min(1, u * 5) * (1 - u));
    this.line(s, k, k === 0 ? u1 : u0, cx, cy, rot, Math.min(1, b * 2.5), 1 - SINK_ROLL * 0.8 * ease(b / 5), k === 0 ? 1 : -1);
  }

  /** 切り抜いた 1 切れを置く（u0〜u1 は艦首からの割合） */
  private put(s: number, k: number, u0: number, u1: number, cx: number, cy: number, rot: number, roll: number, lit: number, under: number): void {
    if (!this.hulls[s]?.texture) return;
    const up = this.up[s * 2 + k]!;
    const lo = this.lo[s * 2 + k]!;
    const fw = up.frame.realWidth;
    const fh = up.frame.realHeight;
    const sx = (this.beam[s]! * roll) / fw;
    const sy = this.len[s]! / fh;
    const y0 = Math.round(fh * u0);
    up.setCrop(0, y0, fw, Math.max(1, Math.round(fh * u1) - y0)).setPosition(cx, cy).setRotation(rot).setScale(sx, sy).setTint(shade(lit, this.tint[s]!)).setAlpha(1);
    const c = this.crack[s]!;
    const h0 = this.split[s] === 1 && k === 1 ? Math.round(fh * c) : 0; // 水の下の影は、折れた後は自分の半分だけ
    const h1 = this.split[s] === 1 && k === 0 ? Math.round(fh * c) : fh;
    lo.setCrop(0, h0, fw, h1 - h0).setPosition(cx, cy).setRotation(rot).setScale(sx * 0.97, sy).setTint(0x2a4450).setAlpha(under);
    if (!up.visible) up.setVisible(true);
    if (!lo.visible) lo.setVisible(true);
    const bn = this.scorch[s] === 1 ? this.burnt[s * 2 + k] : undefined;
    if (bn) {
      const bh = bn.frame.realHeight;
      const by = Math.round(bh * u0);
      bn.setCrop(0, by, bn.frame.realWidth, Math.max(1, Math.round(bh * u1) - by)).setPosition(cx, cy).setRotation(rot).setScale((this.beam[s]! * roll) / bn.frame.realWidth, this.len[s]! / bh).setAlpha(Math.min(1, this.now / 0.8));
      if (!bn.visible) bn.setVisible(true);
    }
    const cut = this.split[s] === 1 && this.now >= SINK_SPLIT_S;
    for (let f = 0; f < NF; f++) if (!cut || (this.fu[s * NF + f]! < c ? 0 : 1) === k) this.burn(s * NF + f, s, u0, u1, cx, cy, rot);
  }

  /** 甲板の火 i: 船体の切れと一緒に動き、呑まれる線（u0・u1）が近づくと細る */
  private burn(i: number, s: number, u0: number, u1: number, cx: number, cy: number, rot: number): void {
    const g = this.fires[i]!;
    const u = this.fu[i]!;
    const L = this.len[s]!;
    const d = this.fd[i]!;
    const room = Math.min(u0 > 0 ? u - u0 : 1, u1 < 1 ? u1 - u : 1) * L;
    const k = d <= 0 ? 0 : Math.min(1, room / (d * 0.8)) * Math.min(1, Math.max(0, this.now - (this.split[s] === 1 ? CAPITAL_FIRE_FROM_S : 0.25) - this.fp[i]! * 0.9) / 0.6);
    if (k <= 0.05) {
      if (g.visible) g.setVisible(false);
      return;
    }
    const fr = Math.floor((this.t / FLAME_LOOP_S + this.fp[i]!) * FLAME_N) % FLAME_N;
    if (fr !== this.fr[i]) {
      this.fr[i] = fr;
      g.setFrame(FLAME_FRAMES[i % FLAME_FRAMES.length]![fr]!, false, false);
    }
    const along = (0.5 - u) * L;
    const side = this.fq[i]! * this.beam[s]!;
    const sin = Math.sin(rot);
    const cos = Math.cos(rot);
    g.setPosition(cx + sin * along + cos * side, cy - cos * along + sin * side).setScale((d / FLAME_BODY_PX) * (0.4 + 0.6 * k));
    if (!g.visible) g.setVisible(true);
  }

  /** 見た目の時計（1 フレームに 1 回） */
  tick(dt: number): void {
    this.t += dt;
  }

  /** 呑まれる線の泡（at は艦首からの割合・roll は傾いて縮んだ幅の倍・dir は残っている船体の側＝艇首 1・船尾 −1） */
  private line(s: number, k: number, at: number, cx: number, cy: number, rot: number, level: number, roll: number, dir: number): void {
    const d = (0.5 - at) * this.len[s]!;
    const p = this.shape[s] ?? null;
    const j = Math.min(HULL_STATIONS - 1.001, Math.max(0, at * (HULL_STATIONS - 1)));
    const i = Math.floor(j);
    const w = p === null ? 1 : p[i]! + (p[i + 1]! - p[i]!) * (j - i);
    this.foam.put(s * 2 + k, cx + Math.sin(rot) * d, cy - Math.cos(rot) * d, rot, this.beam[s]!, level, (this.beam[s]! / 2) * w * roll, dir);
  }

  clear(s: number): void {
    this.hulls[s] = null;
    for (let k = s * 2; k < s * 2 + 2; k++) {
      this.up[k]!.setVisible(false);
      this.lo[k]!.setVisible(false);
      this.burnt[k]?.setVisible(false);
      this.foam.settle(k);
    }
    for (let f = s * NF; f < (s + 1) * NF; f++) this.fires[f]!.setVisible(false);
  }

  destroy(): void {
    for (const list of [this.up, this.lo, this.burnt, this.fires]) {
      for (const g of list) g.destroy();
      list.length = 0;
    }
  }
}

/** 元の色 rgb を、明るさ v（0〜1）で暗く（沈むほど暗く、少し青く） */
export function shade(v: number, rgb: number): number {
  const r = ((rgb >> 16) & 255) * v;
  const g = ((rgb >> 8) & 255) * v * 0.97;
  const b = (rgb & 255) * Math.min(1, v * 0.92 + 0.08);
  return (Math.round(r) << 16) | (Math.round(g) << 8) | Math.round(b);
}
