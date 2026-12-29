// 陸の絵の持ち主（v0.13.17。前の岸の帯と無地の塗りに替えた）: 焼いた切れ（assets/land-art）を assets/land-quads の並べ方で置く。縁の外へは続いて外の海へ溶ける。論理の岸の線・着弾の陸の判定（systems/land-near）は変えない。
// 焼けていない切れの所は土地の平均の色のぼけた塗り（急いで出撃した時だけ）で、焼けた切れは LAND_FADE_S で浮かび（隣がまだの端は塗りへ溶ける）、塗りは消える。
// §7: 確保は constructor と切れが焼けた時だけ。毎フレームは残りを少し焼く・寄せ波の位置と濃さ・画面の外の絵を休ませる・夜明けの段が変わった時だけ色を掛け直す。塗りは陸 1 層 ＋ 波打ち際の細い 2 枚。
import type Phaser from 'phaser';
import { landFillKey, landReady, prepareLand, startLand, type LandSet } from '../assets/land-art';
import { endMissionArtGrowth, growMissionArt } from '../assets/mission-art';
import { landQuads, surfPhase, type LandQuad } from '../assets/land-quads';
import { landLines, type LandSource } from '../assets/land-source';
import { LAND_HALF, LAND_SURF_BAND, type LandTile } from '../assets/land-tiles';
import { mixRgb } from '../assets/sea-shape';
import { SEA_LIGHT_STEPS } from '../config/dawn-config';
import {
  LAND_BAND_DEPTH, LAND_DAWN_POW, LAND_DAWN_TINT, LAND_FADE_S, LAND_FILL_DEPTH, LAND_FILL_TEX, LAND_HALF_ZOOM, LAND_SIDE_M, LAND_SOLID_GAP_M, LAND_SOLID_M, LAND_START_MS, LAND_SURF_ALPHA, LAND_SURF_DEPTH, LAND_SURF_EBB, LAND_SURF_PERIOD_S, LAND_SURF_RUN_M, LAND_SURF_TINT, LAND_TINT,
} from '../config/land-art-config';
import { LAND_PLACES } from '../config/land-place-config';
import { LAND_BEYOND } from '../config/sea-art-config';
import { bakeTint, cornerAlpha, flatRenderer } from './canvas-tint';
import { LandDark } from './land-dark';
import { litLand } from './land-light';
import { setLandLines } from './land-near';
import { seaPhase } from './sea-phase';

type Img = Phaser.GameObjects.Image;
/** 置いた 1 枚と、その元の濃さと場所 */
interface Piece { readonly img: Img; readonly q: LandQuad; readonly sign: number; /** 寄せ波の時のずれ [左の辺, 右の辺] */ readonly ph: readonly [number, number] }
/** 切れ 1 枚ぶん: 浮かんだ割合 0〜1・下の塗りとその残り 1〜0・同じ段の左右の隣（無ければ null） */
interface Group { readonly set: LandSet; readonly tile: LandTile; pieces: Piece[]; fills: { readonly img: Img; readonly q: LandQuad }[]; shown: number; under: number; prev: Group | null; next: Group | null }
/** 画面の外の絵を休ませる余り m */
const REST_M = 60;
/** Canvas の時に右下へ重ねる幅 m */
const FLAT_LAP_M = 0.7;

export class LandFx {
  private readonly groups: Group[] = [];
  private readonly surfs: Piece[] = [];
  /** Canvas のレンダラーか（色は絵へ焼き、四隅の濃さは平均で） */
  private readonly flat: boolean;
  private readonly night: number;
  private readonly day: number;
  private readonly moon: LandSource['mission']['moon'];
  private step = -1;
  private tint = 0xffffff;
  private surfTint = 0xffffff;
  private surfAlpha = 0;
  private t = 0;
  /** まだ焼けていない切れの数・浮かんでいる途中か */
  private left = 0;
  /** 半分の大きさの写しを貼っているか（引いた画面） */
  private small = false;
  private growing = false;
  /** 黒い尾根の影（背に岸の規則のある岸だけ） */
  private readonly dark: LandDark;

  constructor(private readonly scene: Phaser.Scene, s: LandSource, boat: { readonly x: number; readonly y: number }) {
    this.flat = flatRenderer(scene);
    const sets = prepareLand(scene, s);
    const over = LAND_PLACES[s.mission.id]?.tint;
    this.moon = s.mission.moon;
    this.day = over?.day ?? (this.moon === 'day' ? LAND_TINT.day : LAND_DAWN_TINT);
    this.night = this.moon === 'day' ? this.day : (over?.night ?? LAND_TINT[this.moon]);
    seaPhase.land = sets.length > 0; // 海の灯りは陸の下・陸の上では木と砂が照らされる（systems/land-light）
    seaPhase.coastN = sets.some((q) => q.shore.north); // 縁の線の先の浅い海へ、線で暗く切れずに続く（systems/sea-plane）
    seaPhase.coastS = sets.some((q) => !q.shore.north);
    setLandLines(landLines(s, LAND_BEYOND.fadeM)); // 陸に落ちた弾は土煙（systems/splash-pool）
    if (sets.length > 0) startLand(scene, LAND_START_MS, boat);
    this.dark = new LandDark(scene, sets, this.flat);
    this.applyStep(0);
    this.dark.grow();
    litLand.length = 0;
    for (const set of sets) {
      const list = set.tiles.map((tile): Group => ({ set, tile, pieces: [], fills: [], shown: 0, under: 0, prev: null, next: null }));
      for (const g of list) { // 右の隣（岸の 1 周の終わりの隣は始め）
        const { x0, wM } = g.tile.q, x = x0 + wM < set.shore.period - 1 ? x0 + wM : 0;
        g.next = list.find((k) => k.tile.band === g.tile.band && Math.abs(k.tile.q.x0 - x) < 1) ?? null;
        if (g.next) g.next.prev = g;
        this.groups.push(g);
      }
    }
    this.left = this.groups.reduce((n, g) => n + (landReady(scene, g.tile.key) ? 0 : 1), 0);
    const soft = (this.growing = this.left > 0);
    for (const g of this.groups) {
      if (soft && g.tile.band !== LAND_SURF_BAND) this.fill(g);
      if (landReady(scene, g.tile.key)) { g.shown = 1; this.place(g, soft); }
    }
    if (soft) this.fade(0);
    else this.cover();
  }

  private frame(key: string, x: number, y: number, w: number, h: number): string {
    const tex = this.scene.textures.get(key), name = `f${x}.${y}.${w}.${h}`;
    if (!tex.has(name)) tex.add(name, 0, x, y, w, h);
    return name;
  }
  private add(q: LandQuad, key: string, frame: string, depth: number): Img {
    const lap = this.flat && q.surf < 0 && Math.min(...q.a) >= 1 ? FLAT_LAP_M : 0; // Canvas は隣との境に 1 画素の暗い線が出る
    return this.scene.add.image(q.x, q.y, key, frame).setOrigin(0, 0).setDisplaySize(q.w + lap, q.h + lap).setDepth(depth);
  }
  /** 焼けた切れを置く（soft: 左右の端を帯に分け、隣が浮かぶまで塗りへ溶かす） */
  private place(g: Group, soft: boolean): void {
    const { shore } = g.set, { key, band, q: r } = g.tile;
    for (const q of landQuads(shore, g.tile, soft && band !== LAND_SURF_BAND ? LAND_SIDE_M : 0, this.flat)) {
      const surf = q.surf >= 0;
      const img = this.add(q, key, this.frame(key, q.fx, q.fy, q.fw, q.fh), surf ? LAND_SURF_DEPTH : LAND_BAND_DEPTH[band === 0 ? 0 : 1]);
      cornerAlpha(img.setTint(surf ? this.surfTint : this.tint), this.flat, q.a[0], q.a[1], q.a[2], q.a[3]);
      const p: Piece = { img, q, sign: shore.sign, ph: surf ? [surfPhase(shore, g.tile, q.fx), surfPhase(shore, g.tile, q.fx + q.fw)] : [0, 0] };
      if (surf) this.surfs.push(p);
      if (band === 0) litLand.push({ img, x0: q.x, x1: q.x + q.w, y0: q.y, y1: q.y + q.h, u0: q.fx / r.w, ku: q.fw / r.w / q.w, v0: q.fy / r.h, kv: q.fh / r.h / q.h, shoreY: shore.y, sign: shore.sign, litL: q.lit[0], litR: q.lit[1] });
      g.pieces.push(p);
      if (this.small) this.dress(p, g.tile);
    }
    if (this.flat) bakeTint(this.scene, key, band === LAND_SURF_BAND ? this.surfTint : this.tint);
  }
  /** 焼けるまでの塗り: 同じ四角に、平均の色の絵の同じ所を伸ばす */
  private fill(g: Group): void {
    const { shore } = g.set, { q: r, band } = g.tile, key = landFillKey(this.scene, shore);
    const [W, H] = LAND_FILL_TEX, deep = shore.sign > 0 ? H - 1 : 0;
    g.under = 1;
    if (this.flat) bakeTint(this.scene, key, this.tint);
    for (const q of landQuads(shore, g.tile, 0, this.flat)) {
      const x = Math.min(W - 1, Math.floor(((r.x0 + q.fx / r.s) / shore.period) * W)), w = Math.max(1, Math.min(W - x, Math.round((q.fw / r.s / shore.period) * W)));
      const y = band === 0 ? Math.min(H - 1, Math.round((q.fy / r.h) * H)) : deep, h = band === 0 ? Math.max(1, Math.min(H - y, Math.round((q.fh / r.h) * H))) : 1;
      g.fills.push({ img: this.add(q, key, this.frame(key, x, y, w, h), LAND_FILL_DEPTH).setTint(this.tint), q });
    }
  }
  /** 残りの切れ: 少し焼き、焼けた物を置いて浮かべる */
  private grow(realDt: number, boat: { readonly x: number; readonly y: number }): void {
    growMissionArt(this.scene, boat);
    this.dark.grow();
    for (let i = 0; i < this.groups.length; i++) {
      const g = this.groups[i]!;
      if (g.pieces.length === 0 && landReady(this.scene, g.tile.key)) { this.place(g, true); this.left--; }
    }
    this.fade(realDt / LAND_FADE_S);
    if (this.left === 0 && this.groups.every((g) => g.shown >= 1 && g.fills.length === 0)) this.settle();
  }
  /** 浮かぶ割合と塗りの残りを k 進め、濃さを書く */
  private fade(k: number): void {
    for (const g of this.groups) if (g.pieces.length > 0) g.shown = Math.min(1, g.shown + k);
    for (const g of this.groups) {
      const [l, r] = [g.prev ? g.prev.shown : 1, g.next ? g.next.shown : 1];
      for (const { img, q } of g.pieces) {
        if (q.surf >= 0) continue;
        const [a, b] = [g.shown * (q.side[0] ? l : 1), g.shown * (q.side[1] ? r : 1)];
        cornerAlpha(img, this.flat, q.a[0] * a, q.a[1] * b, q.a[2] * a, q.a[3] * b);
      }
      if (g.under > 0 && g.shown >= 1 && l >= 1 && r >= 1) g.under = Math.max(0, g.under - k);
      for (const { img, q } of g.fills) cornerAlpha(img, this.flat, q.a[0] * g.under, q.a[1] * g.under, q.a[2] * g.under, q.a[3] * g.under);
      if (g.under > 0 || g.fills.length === 0) continue;
      for (const f of g.fills) f.img.destroy();
      g.fills.length = 0;
    }
  }
  /** 全部そろった: 端の帯の無い四角に置き直す（描く物を減らす） */
  private settle(): void {
    this.growing = false;
    litLand.length = 0;
    for (const g of this.groups) {
      if (g.tile.band === LAND_SURF_BAND) continue;
      for (const p of g.pieces) p.img.destroy();
      g.pieces.length = 0;
      this.place(g, false);
    }
    this.cover();
  }
  /** 陸で隠れる所の海を塗らない（塗る画素を減らす。縁の内の、水道から離れた所だけ） */
  private cover(): void {
    const out: { x0: number; x1: number; y0: number; y1: number }[] = [];
    for (const { shore: s } of new Set(this.groups.map((g) => g.set))) {
      const cut = [0, ...s.gaps.flatMap((g) => [g.x0 - LAND_SOLID_GAP_M, g.x1 + LAND_SOLID_GAP_M]), s.width];
      const [a, b] = [s.y + s.sign * LAND_SOLID_M[0], s.y + s.sign * LAND_SOLID_M[1]];
      for (let i = 0; i + 1 < cut.length; i += 2) if (cut[i + 1]! > cut[i]!) out.push({ x0: cut[i]!, x1: cut[i + 1]!, y0: Math.min(a, b), y1: Math.max(a, b) });
    }
    seaPhase.solid = out;
  }

  /** 毎フレーム（world-art から） */
  update(realDt: number, step: number, boat: { readonly x: number; readonly y: number }): void {
    if (this.groups.length === 0) return;
    if (this.growing) this.grow(realDt, boat);
    if (step !== this.step) this.applyStep(step);
    const small = this.scene.cameras.main.zoom < LAND_HALF_ZOOM;
    if (small !== this.small) this.swap(small);
    this.rest();
    this.t += realDt;
    const w = (Math.PI * 2) / LAND_SURF_PERIOD_S;
    for (let i = 0; i < this.surfs.length; i++) {
      const { img, q, sign, ph } = this.surfs[i]!;
      if (!img.visible) continue;
      const u = this.t * w - q.surf * 1.9; // 沖の波（1）が先に寄せ、波打ち際（0）が続く
      const a = this.white(u - ph[0], q.surf), b = this.white(u - ph[1], q.surf);
      img.y = q.y + sign * LAND_SURF_RUN_M * (Math.sin(u) - 0.5) * 0.5;
      cornerAlpha(img, this.flat, a * q.a[0], b * q.a[1], a * q.a[2], b * q.a[3]);
    }
  }
  /** 波の時 u の白さ */
  private white(u: number, surf: number): number {
    return this.surfAlpha * (LAND_SURF_EBB + (1 - LAND_SURF_EBB) * (0.5 + 0.5 * Math.sin(u))) * (surf > 0 ? 0.8 : 1);
  }
  /** 引いた画面では半分の大きさの写しを貼る（またいだ時だけ。写しの無い切れはそのまま） */
  private swap(small: boolean): void {
    this.small = small;
    for (const g of this.groups) if (g.tile.half) for (const p of g.pieces) this.dress(p, g.tile);
  }
  private dress(p: Piece, t: LandTile): void {
    const { q } = p, k = this.small && t.half && !this.flat ? 2 : 1, key = k === 2 ? t.key + LAND_HALF : t.key;
    p.img.setTexture(key, this.frame(key, q.fx / k, q.fy / k, q.fw / k, q.fh / k)).setDisplaySize(q.w, q.h);
  }
  /** 画面の外の絵を休ませる（描く物を減らす） */
  private rest(): void {
    const v = this.scene.cameras.main.worldView;
    if (v.width <= 0) return; // 1 コマ目: カメラがまだ範囲を求めていない（全部を休ませると、陸の無い海が 1 コマ出る）
    const [x0, x1, y0, y1] = [v.x - REST_M, v.right + REST_M, v.y - REST_M, v.bottom + REST_M];
    for (let i = 0; i < this.groups.length; i++) {
      const g = this.groups[i]!;
      for (let k = 0; k < g.pieces.length; k++) this.wake(g.pieces[k]!.img, g.pieces[k]!.q, x0, x1, y0, y1);
      for (let k = 0; k < g.fills.length; k++) this.wake(g.fills[k]!.img, g.fills[k]!.q, x0, x1, y0, y1);
    }
  }
  private wake(img: Img, q: LandQuad, x0: number, x1: number, y0: number, y1: number): void {
    const on = q.x < x1 && q.x + q.w > x0 && q.y < y1 && q.y + q.h > y0;
    if (on !== img.visible) img.setVisible(on);
  }

  private applyStep(step: number): void {
    this.step = step;
    const f = step <= 0 ? 0 : step >= SEA_LIGHT_STEPS ? 1 : step / SEA_LIGHT_STEPS;
    this.tint = mixRgb(this.night, this.day, f ** LAND_DAWN_POW);
    this.surfTint = mixRgb(LAND_SURF_TINT[this.moon], LAND_SURF_TINT.day, f);
    this.dark.step(f);
    this.surfAlpha = LAND_SURF_ALPHA[this.moon] + (LAND_SURF_ALPHA.day - LAND_SURF_ALPHA[this.moon]) * f;
    for (const g of this.groups) {
      for (const p of g.pieces) p.img.setTint(p.q.surf < 0 ? this.tint : this.surfTint);
      for (const f of g.fills) f.img.setTint(this.tint);
      if (!this.flat) continue;
      if (g.pieces.length > 0) bakeTint(this.scene, g.tile.key, g.tile.band === LAND_SURF_BAND ? this.surfTint : this.tint);
      if (g.fills.length > 0) bakeTint(this.scene, landFillKey(this.scene, g.set.shore), this.tint);
    }
  }

  destroy(): void {
    endMissionArtGrowth();
    this.dark.destroy();
    setLandLines(null);
    litLand.length = 0;
    seaPhase.solid = [];
    for (const g of this.groups) {
      for (const p of g.pieces) p.img.destroy();
      for (const f of g.fills) f.img.destroy();
    }
    this.groups.length = this.surfs.length = 0;
  }
}
