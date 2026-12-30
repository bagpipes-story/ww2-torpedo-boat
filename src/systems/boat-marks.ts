// 自艇のまわりの海の上の印（v0.13.20）: 見つかる距離の輪・見つかった瞬間に広がる赤い輪・撃たれた／照らされた向きの弧・曲がれの矢印・帰る段の青い山形。魚雷の印は systems/torpedo-marks。世界のシーンに置く（自艇の絵とずれない）。
// 世界は読むだけ＝見た目だけ（輪の距離は一時停止の海図がもう出している値）。値は HUD の入れ物（core/hud-view）と狙いの入れ物（core/aim-view）を Registry から、命中の向きは core/hud-telemetry の写しから。
// 太さと印の大きさは画面の px でそろえる（引いても寄っても同じ太さ）。輪は画面より大きくなれば薄れて消える。§7: 1 枚の絵の四角を積むだけ・確保しない。
import type Phaser from 'phaser';
import { RENDER_SCALE } from '../config/game-config';
import { FX_DEPTH } from '../config/fx-depth-config';
import { GOLD_DIM } from '../config/hud-dial-config';
import { INK_AMBER, INK_BLUE, INK_LUME, INK_RED, INK_SMOKE } from '../config/hud-ink-config';
import type { HudFrame } from '../assets/hud-atlas-build';
import { REGISTRY_KEY_AIM, type AimView } from '../core/aim-view';
import { HomeCall } from '../core/home-call';
import type { HudTelemetry } from '../core/hud-telemetry';
import { STEALTH_CLEAR, STEALTH_LIT, STEALTH_NEAR, STEALTH_SMOKE, TURN_ANY, TURN_LEFT, TURN_NONE, TURN_RIGHT, TURN_TO, stealthHot, type HudView } from '../core/hud-view';
import { HudLayer } from './hud-layer';
import type { HudPen } from './hud-pen';
import { TorpedoMarks } from './torpedo-marks';

export const REGISTRY_KEY_HUD_VIEW = 'hudView';
/** 輪と線の深さ（魚雷 8 と船体の下・暴風の帯の上）と、向きの弧の深さ */
const DEPTH_SEA = 7.6;
/** 輪が薄れ始める・消える半径（画面の px） */
const RING_FADE = [560, 860] as const;
/** 見つかった瞬間に広がる輪: 秒・始まりと終わりの半径 px・次に出せるまでの秒（任務・殴り込み） */
const SPOT = { s: 0.55, r0: 26, r1: 280, gapS: 3, raidGapS: 8 } as const;
const HURT_S = 1;
const D2R = Math.PI / 180;

export interface MarkBoat { readonly x: number; readonly y: number; readonly headingDeg: number }
export interface MarksSource {
  /** 自艇（殴り込みは乗っている隊の隊長艇） */
  readonly own: MarkBoat;
  /** 一緒に撃つ艇（任務は自艇だけ） */
  readonly shooters: () => readonly MarkBoat[];
  /** 見越し点（任務だけ。前からある補助＝systems/mission-effects の LeadMarker が置く） */
  readonly lead?: { readonly on: boolean; readonly x: number; readonly y: number } | undefined;
  /** 命中・狙った艦・撃たれた向きの写し（任務の systems/strike-feed・殴り込みの raid-strike-feed） */
  readonly news: HudTelemetry;
  /** 輪を出す（jp_03 は出さない） */
  readonly ring: boolean;
  readonly raid: boolean;
}

export class BoatMarks {
  private readonly sea: HudLayer;
  private readonly top: HudLayer;
  private readonly turn: HudFrame;
  private readonly arrow: HudFrame;
  private readonly chev: HudFrame;
  private readonly torp: TorpedoMarks;
  private readonly home = new HomeCall();
  private view: HudView | null = null;
  private aim: AimView | null = null;
  private t = 0;
  private hurtS = 0;
  private hurtSeq = 0;
  private litS = 0;
  private wasLit = false;
  private wasHot = false;
  private spotS = 0;
  private spotGapS = 0;
  private seat = NaN;
  private home01 = 0;
  private homeA = 1;
  private shownR = 0;
  /** 見つかった瞬間の通し番号（HUD が「発見された！」を出す合図） */
  spotSeq = 0;

  constructor(private readonly scene: Phaser.Scene, private readonly src: MarksSource) {
    this.sea = new HudLayer(scene, DEPTH_SEA);
    this.top = new HudLayer(scene, FX_DEPTH.mark + 0.1);
    this.turn = this.top.pen.frameOf('turn');
    this.arrow = this.top.pen.frameOf('arrow');
    this.chev = this.top.pen.frameOf('chev');
    this.torp = new TorpedoMarks(src, this.sea.pen);
    this.hurtSeq = src.news.hurtSeq;
    this.sea.add({ draw: (p) => this.drawSea(p) });
    this.top.add({ draw: (p) => this.drawTop(p) });
  }

  /** 毎フレーム（実秒） */
  update(dt: number): void {
    this.t += dt;
    this.view = (this.scene.registry.get(REGISTRY_KEY_HUD_VIEW) as HudView | undefined) ?? null;
    this.aim = (this.scene.registry.get(REGISTRY_KEY_AIM) as AimView | undefined) ?? null;
    const { news } = this.src;
    this.hurtS = Math.max(0, this.hurtS - dt);
    if (news.hurtSeq !== this.hurtSeq) {
      this.hurtSeq = news.hurtSeq;
      this.hurtS = HURT_S;
    }
    const v = this.view;
    this.litS = Math.max(0, this.litS - dt);
    const lit = v !== null && v.stealth === STEALTH_LIT;
    const hot = v !== null && stealthHot(v.stealth);
    if (v !== null && v.seat !== this.seat) this.board(v, hot, lit);
    if (lit && !this.wasLit) this.litS = 1.2;
    this.wasLit = lit;
    this.spotS = Math.max(0, this.spotS - dt);
    this.spotGapS -= dt;
    if (hot && !this.wasHot && this.spotGapS <= 0) {
      this.spotS = SPOT.s;
      this.spotGapS = this.src.raid ? SPOT.raidGapS : SPOT.gapS;
      this.spotSeq++;
    }
    this.wasHot = hot;
    this.home01 = v === null ? 0 : this.home.step(v.goHome, v.headingDeg, v.homeDeg, dt);
    // 命令の板が家の側に出ている間は、山形を引っ込める（板の裏を流れない）
    const under = v !== null && v.plateV !== 0 && -Math.cos(v.homeDeg * D2R) * v.plateV > 0.3;
    this.homeA += ((under ? 0 : 1) - this.homeA) * Math.min(1, dt * 7);
    // 速力の段が替わると、輪がなめらかに広がる・縮む
    if (v !== null) this.shownR = this.shownR <= 0 || v.detectM <= 0 ? v.detectM : this.shownR + (v.detectM - this.shownR) * Math.min(1, dt * 5);
  }

  /** 別の艇に乗った（［切替］・隊長艇の交代）: その艇の今の様子から始める＝もう見つかっている隊へ替えても「今見つかった」と言わない・前の艇の輪と弧を持ち越さない */
  private board(v: HudView, hot: boolean, lit: boolean): void {
    if (!Number.isNaN(this.seat)) {
      this.wasHot = hot;
      this.wasLit = lit;
      this.spotS = this.litS = this.hurtS = 0;
      this.shownR = v.detectM;
    }
    this.seat = v.seat;
  }

  private drawSea(p: HudPen): void {
    const v = this.view;
    if (!v) return;
    const px = RENDER_SCALE / p.scale; // 画面の論理 1 px は何 m か
    if (this.src.ring && v.stealth !== STEALTH_CLEAR && this.shownR > 0) this.ring(p, v, px);
    this.torp.draw(p, v, this.aim, px, this.t);
  }

  private ring(p: HudPen, v: HudView, px: number): void {
    const { x, y } = this.src.own;
    const R = this.shownR;
    const Rpx = R / px;
    const fade = 1 - Math.min(1, Math.max(0, (Rpx - RING_FADE[0]) / (RING_FADE[1] - RING_FADE[0])));
    if (fade <= 0) return;
    const s = v.stealth;
    if (stealthHot(s)) {
      // 見つかった後は「どこまで離れれば消えるか」の細い線だけ（合図は広がる輪・脈は舵輪）
      p.arc(x, y, R, 2 * px, 0, 360, INK_RED, 0.45 * fade);
      return;
    }
    const near = s === STEALTH_NEAR;
    const n = Math.max(12, Math.min(72, Math.round((2 * Math.PI * Rpx) / (near ? 44 : 40))));
    const step = 360 / n;
    const ink = near ? INK_AMBER : s === STEALTH_SMOKE ? INK_SMOKE : INK_LUME;
    // 今撃てる（魚雷の盤が金の）間は、琥珀の輪を沈める＝目を引く金は 1 つだけ
    const calm = near ? 1 - GOLD_DIM * v.gold01 : 1;
    const a = (near ? 0.9 * calm : 0.42) * fade;
    for (let i = 0; i < n; i++) p.arc(x, y, R, (near ? 3 : 2) * px, i * step, i * step + step * (near ? 0.7 : 0.46), ink, a);
    if (near && !Number.isNaN(v.enemyDeg)) {
      // 見えている敵の側だけ濃く（どちらから見つかりそうか）
      p.arc(x, y, R, 16 * px, v.enemyDeg - 26, v.enemyDeg, INK_AMBER, 0, 0.6 * calm * fade, true);
      p.arc(x, y, R, 16 * px, v.enemyDeg, v.enemyDeg + 26, INK_AMBER, 0.6 * calm * fade, 0, true);
    }
  }

  private drawTop(p: HudPen): void {
    const v = this.view;
    if (!v) return;
    const { x, y } = this.src.own;
    const px = RENDER_SCALE / p.scale;
    if (this.spotS > 0) {
      const k = 1 - this.spotS / SPOT.s;
      const e = 1 - (1 - k) * (1 - k);
      const r = (SPOT.r0 + (SPOT.r1 - SPOT.r0) * e) * px;
      p.arc(x, y, r, (26 - 14 * k) * px, 0, 360, INK_RED, 0.42 * (1 - k), undefined, true);
      p.arc(x, y, r, (5 - 2.5 * k) * px, 0, 360, INK_RED, 0.9 * (1 - k * k));
    }
    if (this.litS > 0 && !Number.isNaN(v.litDeg)) this.wedge(p, x, y, px, v.litDeg, 0xffe3a8, Math.min(1, this.litS / 0.6) * 0.8, 84);
    if (this.hurtS > 0) this.wedge(p, x, y, px, this.src.news.hurtDeg, INK_RED, Math.min(1, this.hurtS / 0.6), v.turn === TURN_NONE ? 62 : 92);
    if (v.turn !== TURN_NONE) this.turnMarks(p, v, x, y, px);
    else if (this.home01 > 0) this.homeWay(p, v, x, y, px);
  }

  /** 向きの弧（向きが分からなければ輪だけ） */
  private wedge(p: HudPen, x: number, y: number, px: number, deg: number, ink: number, a: number, r: number): void {
    if (Number.isNaN(deg)) {
      p.arc(x, y, r * px, 4 * px, 0, 360, ink, 0.6 * a);
      return;
    }
    p.arc(x, y, r * px, 24 * px, deg - 40, deg, ink, 0, 0.55 * a, true);
    p.arc(x, y, r * px, 24 * px, deg, deg + 40, ink, 0.55 * a, 0, true);
    p.arc(x, y, r * px, 7 * px, deg - 30, deg + 30, ink, a);
    const d = deg * D2R;
    p.img(this.arrow, x + Math.sin(d) * (r + 15) * px, y - Math.cos(d) * (r + 15) * px, ink, a, 1.1 * px, deg);
  }

  /** 家へ: 自艇から家の向きへ流れる 3 つの青い山形 */
  private homeWay(p: HudPen, v: HudView, x: number, y: number, px: number): void {
    const q = (this.t / 1.5) % 1;
    const d = v.homeDeg * D2R;
    for (let i = 0; i < 3; i++) {
      const w = (i + q) / 3;
      const r = (52 + w * 96) * px;
      p.img(this.chev, x + Math.sin(d) * r, y - Math.cos(d) * r, INK_BLUE, Math.sin(w * Math.PI) * this.home01 * this.homeA, (0.82 + 0.34 * w) * px, v.homeDeg);
    }
  }

  /** 曲がれ: 艇の両脇の太い矢印（どちらへでも・片側）か、その方位の矢印 */
  private turnMarks(p: HudPen, v: HudView, x: number, y: number, px: number): void {
    const beat = 0.5 + 0.5 * Math.sin(this.t * 9);
    const r = (56 + 5 * beat) * px;
    if (v.turn === TURN_TO) {
      const d = v.turnDeg * D2R;
      for (let i = 0; i < 2; i++) p.img(this.chev, x + Math.sin(d) * (r + i * 24 * px), y - Math.cos(d) * (r + i * 24 * px), INK_AMBER, i === 0 ? 1 : 0.4 + 0.6 * beat, 1.35 * px, v.turnDeg);
      return;
    }
    for (let s = -1; s <= 1; s += 2) {
      if (v.turn !== TURN_ANY && v.turn !== (s < 0 ? TURN_LEFT : TURN_RIGHT)) continue;
      const deg = v.headingDeg + s * (58 + 8 * beat);
      const d = deg * D2R;
      p.imgXY(this.turn, x + Math.sin(d) * r, y - Math.cos(d) * r, s * 1.05 * px, 1.05 * px, INK_AMBER, 1, deg);
    }
  }

  destroy(): void {
    this.sea.destroy();
    this.top.destroy();
  }
}
