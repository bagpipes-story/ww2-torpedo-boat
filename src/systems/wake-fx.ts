// 船体の航跡と水線の泡の持ち主（描き方は systems/hull-water-draw）。船体ごとに通った道の点を輪に覚え、1 枚の層にまとめて描く（泡の Image を並べない＝切れ目が無く、曲がれば泡も曲がる）。
// - 強さ k は速さから: 自艇（jp_03 は座席の隊長艇）は世界の速力帯 w.band で段を決める（停止 なし・静音 ほとんど見えない・巡航・全速）、ほかの船体は 速さ/基準。速さ＝見つかりやすさ、が目で分かるように。
// - 船体の絵が見えない・薄くなったら、その船体の航跡をすぐ消す（敵の位置をばらさない）。沈み始めた船体は艇首の波と新しい泡をすぐ止め、残した航跡は海の上で薄れるまで置く。艇尾が一度に遠くへ動いたら（やり直し・座席の切り替え）尾をつながない。
// 対象: 自艇・僚艇・隼艇・駆逐艦と輸送船（destroyers.ships）・大発（敵 hunt・味方 convoy）・米PT・jp_03 の 18 隻。卯月と味方の輸送船は停泊なので対象にしない。
// §7: 確保は constructor だけ。update は読んで書くだけ。論理の状態には書かない（art-rules）。
import type Phaser from 'phaser';
import { ensureFxArt } from '../assets/fx-art-queue';
import type { SpeedBand } from '../assets/fx-shape';
import { HAUL_HEADING_DEG } from '../config/evac-dock-art-config';
import { WAKE_HIDE_BELOW_MPS, WAKE_HULL_ALPHA_MIN } from '../config/fx-art-config';
import { FX_DEPTH } from '../config/fx-depth-config';
import { HULL_WATER, type HullWaterArt } from '../config/hull-water-config';
import { registerHulls } from './hull-near';
import { hullProfile } from './hull-profile';
import { HullWater } from './hull-water';
import { drawHullWater } from './hull-water-draw';
import { addQuadLayer, glTextureOf } from './quad-layer';
import { litProbeOf } from './sea-light';
import { WATER_STRIP_KEY } from '../config/water-art-config';

/** 船体の絵から読む物（Phaser の Image が満たす） */
export interface HullImg {
  readonly x: number;
  readonly y: number;
  readonly visible: boolean;
  readonly alpha: number;
  readonly displayHeight: number;
  readonly displayWidth: number;
  readonly texture?: { readonly key: string };
}
/** 船体の状態から読む物（core の BoatState が満たす） */
export interface HullState {
  readonly x: number;
  readonly y: number;
  readonly headingDeg: number;
  readonly speedMps: number;
}
type Hull = { readonly sprite: HullImg; readonly state: HullState; readonly sinking?: boolean };
type EvacSq = { readonly boats: readonly { readonly group: number; readonly slot: number; readonly state: HullState }[]; readonly groups: readonly { readonly leader: number }[] };

/** 世界から読む物（MissionWorld がそのまま満たす。world-art の ArtWorldView に入る） */
export interface WakeWorldView {
  readonly band: SpeedBand;
  readonly boat: Hull;
  readonly escort: { readonly sprite: HullImg; readonly state: { readonly boat: HullState } } | null;
  readonly gunboat: { readonly sprite: HullImg; readonly state: { readonly boat: HullState } } | null;
  readonly destroyers: { readonly ships: readonly Hull[] } | null;
  readonly hunt: { readonly sprites: readonly HullImg[]; readonly flotilla: { readonly barges: readonly HullState[] } } | null;
  readonly convoy: { readonly sprites: readonly HullImg[]; readonly state: { readonly barges: readonly HullState[] } } | null;
  readonly pts: { readonly sprites: readonly HullImg[]; readonly section: { readonly boats: readonly HullState[] } } | null;
  readonly evac: { readonly sq: EvacSq; readonly view: { readonly boats: { readonly imgs: readonly HullImg[] } } | null } | null;
}

/** 船体の絵がこの割合より縮んだら沈んでいる（沈む絵は縮みながら消える） */
const SINK_SHRINK = 0.97;
/** 絵が記録の点からこれだけ離れたら、レールの上（m） */
const HAULED_FROM_M = 0.5;

const smooth = (a: number, b: number, x: number): number => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** 泡の強さ 0〜1（band は自艇だけ。帯の切り替わりで跳ねないよう、値は呼ぶ側がなめらかに追う） */
export function wakeStrength(band: SpeedBand | null, art: HullWaterArt, speedMps: number): number {
  if (speedMps < WAKE_HIDE_BELOW_MPS && band === null) return 0;
  const byspeed = art.floor + (1 - art.floor) * smooth(art.rise[0], art.rise[1], speedMps / art.refMps);
  if (band === null) return byspeed;
  if (band === 'stop') return 0;
  if (band === 'silent') return Math.min(art.floor, byspeed);
  return band === 'cruise' ? Math.min(0.62, Math.max(0.3, byspeed)) : Math.max(0.72, byspeed);
}

export class WakeFx {
  private readonly layer: Phaser.GameObjects.Image;
  private readonly sprites: HullImg[] = [];
  private readonly states: HullState[] = [];
  private readonly hulls: HullWater[] = [];
  /** 沈み始めたかを言う所（艦と自艇。無い船体は絵の縮みで分かる） */
  private readonly fates: ({ readonly sinking?: boolean } | null)[] = [];
  private clock = 0;
  /** 絵だけがドックのレールを進む艇（jp_03。systems/evac-boats-view）の、絵のある所と向き */
  private readonly drawn = { x: 0, y: 0, headingDeg: HAUL_HEADING_DEG, speedMps: 0 };

  constructor(scene: Phaser.Scene, w: WakeWorldView) {
    ensureFxArt(scene);
    const A = HULL_WATER;
    const add = (hull: HullImg, st: HullState, art: HullWaterArt, fate: { readonly sinking?: boolean } | null = null): void => {
      this.fates.push(fate);
      this.sprites.push(hull);
      this.states.push(st);
      this.hulls.push(new HullWater(art, hull.displayHeight, hull.displayWidth, hullProfile(scene, hull.texture?.key), this.hulls.length)); // 船体の大きさは作った時の絵から 1 回（沈没で縮む前）
    };
    add(w.boat.sprite, w.boat.state, A.boat, w.boat); // 0 番＝自艇（速力帯）
    if (w.escort) add(w.escort.sprite, w.escort.state.boat, A.boat);
    if (w.gunboat) add(w.gunboat.sprite, w.gunboat.state.boat, A.boat);
    if (w.destroyers) for (const s of w.destroyers.ships) add(s.sprite, s.state, A.ship, s);
    if (w.hunt) for (let i = 0; i < w.hunt.sprites.length; i++) add(w.hunt.sprites[i]!, w.hunt.flotilla.barges[i]!, A.shoalBarge);
    if (w.convoy) for (let i = 0; i < w.convoy.sprites.length; i++) add(w.convoy.sprites[i]!, w.convoy.state.barges[i]!, A.barge);
    if (w.pts) for (let i = 0; i < w.pts.sprites.length; i++) add(w.pts.sprites[i]!, w.pts.section.boats[i]!, A.boat);
    const sq = w.evac ? w.evac.sq : null;
    if (sq && w.evac!.view) {
      const imgs = w.evac!.view.boats.imgs;
      for (let i = 0; i < imgs.length; i++) add(imgs[i]!, sq.boats[i]!.state, sq.groups[sq.boats[i]!.group]!.leader === sq.boats[i]!.slot ? A.boat : A.follower);
    }
    registerHulls(scene, this.hulls);
    const tex = glTextureOf(scene, WATER_STRIP_KEY);
    this.layer = addQuadLayer(scene, FX_DEPTH.wake, (pen) => {
      if (tex === null) return;
      pen.use(tex);
      const probe = litProbeOf(scene);
      for (let i = 0; i < this.hulls.length; i++) drawHullWater(pen, this.hulls[i]!, this.clock, probe);
    });
  }

  /** 毎フレーム（world-art から。船体の絵の同期の後＝このフレームの位置。realDt は見た目の時計） */
  update(realDt: number, w: WakeWorldView): void {
    this.clock += realDt;
    for (let i = 0; i < this.hulls.length; i++) {
      const img = this.sprites[i]!;
      const st = this.states[i]!;
      const h = this.hulls[i]!;
      const seen = img.visible && img.alpha > 0;
      const dead = this.fates[i]?.sinking === true || img.displayWidth < h.beam * SINK_SHRINK;
      const k = !dead && seen && img.alpha >= WAKE_HULL_ALPHA_MIN ? wakeStrength(i === 0 ? w.band : null, h.art, st.speedMps) * img.alpha : 0;
      const hauled = w.evac !== null && seen && !dead && Math.abs(img.x - st.x) + Math.abs(img.y - st.y) > HAULED_FROM_M;
      if (hauled) { // 台車で上がる艇: 船体のまわりの水は絵と一緒に進む（前は記録の点に艇の形の暗い影が残り、沈んだ艇に見えた）。泡は立てない
        this.drawn.x = img.x;
        this.drawn.y = img.y;
      }
      h.follow(hauled ? this.drawn : st, hauled ? 0 : k, seen ? img.alpha : 0, this.clock, realDt, dead);
    }
  }

  /** 覚えている点の数の上限（道具と試験が読む） */
  get points(): number {
    let n = 0;
    for (const h of this.hulls) n += h.cap;
    return n;
  }

  destroy(): void {
    this.layer.destroy();
    this.hulls.length = 0;
  }
}
