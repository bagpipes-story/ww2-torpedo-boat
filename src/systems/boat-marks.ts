// 自艇のまわりの海の上の印（v0.13.20）: 見つかる距離の輪・魚雷を押している間の「離せば出る線」・撃たれた／照らされた向きの弧・曲がれの矢印。世界のシーンに置く（自艇の絵とずれない）。
// 世界は読むだけ＝見た目だけ（輪の距離は一時停止の海図がもう出している値・線は撃った時と同じ間隔の式）。値は HUD の入れ物（core/hud-view）と狙いの入れ物（core/aim-view）を Registry から。
// 太さと印の大きさは画面の px でそろえる（引いても寄っても同じ太さ）。輪は画面より大きくなれば薄れて消える。§7: 1 枚の絵の四角を積むだけ・確保しない。
import type Phaser from 'phaser';
import { RENDER_SCALE } from '../config/game-config';
import { FX_DEPTH } from '../config/fx-depth-config';
import { INK_AMBER, INK_DIM, INK_GOLD, INK_LUME, INK_RED, INK_SMOKE } from '../config/hud-ink-config';
import type { HudFrame } from '../assets/hud-atlas-build';
import { LOCK_MIN_RANGE_M, REGISTRY_KEY_AIM, reticleLock, type AimView } from '../core/aim-view';
import { STEALTH_CLEAR, STEALTH_LIT, STEALTH_NEAR, STEALTH_SMOKE, TURN_ANY, TURN_LEFT, TURN_NONE, TURN_RIGHT, TURN_TO, stealthHot, type HudView } from '../core/hud-view';
import { HudLayer } from './hud-layer';
import type { HudPen } from './hud-pen';

export const REGISTRY_KEY_HUD_VIEW = 'hudView';
/** 輪と線の深さ（魚雷 8 と船体の下・暴風の帯の上）と、向きの弧の深さ */
const DEPTH_SEA = 7.6;
/** 線の長さ m・武装の前の 100 m・目盛りの間 m */
const AIM = { armM: 100, len: 1300, tick: 200, bowM: 14 } as const;
/** 輪が薄れ始める・消える半径（画面の px） */
const RING_FADE = [560, 860] as const;
/** 見つかった瞬間の輪の光（秒） */
const SEEN_FLASH_S = 1.3;
const D2R = Math.PI / 180;

export interface MarkBoat { readonly x: number; readonly y: number; readonly headingDeg: number }
export interface MarksSource {
  /** 自艇（殴り込みは乗っている隊の隊長艇） */
  readonly own: MarkBoat;
  /** 一緒に撃つ艇（任務は自艇だけ） */
  readonly shooters: () => readonly MarkBoat[];
  /** 見越し点（任務だけ。前からある補助＝systems/mission-effects の LeadMarker が置く） */
  readonly lead?: { readonly on: boolean; readonly x: number; readonly y: number } | undefined;
  /** 輪を出す（jp_03 は出さない） */
  readonly ring: boolean;
}

export class BoatMarks {
  private readonly sea: HudLayer;
  private readonly top: HudLayer;
  private readonly turn: HudFrame;
  private readonly arrow: HudFrame;
  private view: HudView | null = null;
  private aim: AimView | null = null;
  private t = 0;
  private hurtS = 0;
  private hurtDeg = NaN;
  private litS = 0;
  private lock01 = 0;
  /** 見越し点が艇首の線に合っている（輪が閉じる・魚雷の盤が金になる。判定は core/aim-view） */
  private locked = false;
  private seenS = 0;
  private wasHot = false;
  private wasLit = false;
  private lastHp = 0;
  private lastSquad = -2;

  constructor(private readonly scene: Phaser.Scene, private readonly src: MarksSource) {
    this.sea = new HudLayer(scene, DEPTH_SEA);
    this.top = new HudLayer(scene, FX_DEPTH.mark + 0.1);
    this.turn = this.top.pen.frameOf('turn');
    this.arrow = this.top.pen.frameOf('arrow');
    this.sea.add({ draw: (p) => this.drawSea(p) });
    this.top.add({ draw: (p) => this.drawTop(p) });
  }

  /** HP が減った: 照らしている艦の向き、無ければ見つかっている時の見えている敵の向き（どちらも画面に出ている物）。分からなければ輪だけ */
  private watchHull(v: HudView): void {
    const loss = this.lastHp - v.hp;
    if (loss > 0.6 && loss < v.hpMax && this.lastSquad === v.squadNo) {
      this.hurtS = 1;
      this.hurtDeg = !Number.isNaN(v.litDeg) ? v.litDeg : stealthHot(v.stealth) ? v.enemyDeg : NaN;
    }
    this.lastHp = v.hp;
    this.lastSquad = v.squadNo;
  }

  /** 毎フレーム（実秒） */
  update(dt: number): void {
    this.t += dt;
    this.view = (this.scene.registry.get(REGISTRY_KEY_HUD_VIEW) as HudView | undefined) ?? null;
    this.aim = (this.scene.registry.get(REGISTRY_KEY_AIM) as AimView | undefined) ?? null;
    this.watchLock();
    this.hurtS = Math.max(0, this.hurtS - dt);
    if (this.view) this.watchHull(this.view);
    this.litS = Math.max(0, this.litS - dt);
    const lit = this.view !== null && this.view.stealth === STEALTH_LIT;
    if (lit && !this.wasLit) this.litS = 1.2;
    this.wasLit = lit;
    this.seenS = Math.max(0, this.seenS - dt);
    const hot = this.view !== null && stealthHot(this.view.stealth);
    if (hot && !this.wasHot) this.seenS = SEEN_FLASH_S;
    this.wasHot = hot;
  }

  /** 見越し点が合ったかを数え、魚雷の盤へ渡す（輪を出していない出撃と殴り込みでは決して合わない） */
  private watchLock(): void {
    const { lead, own } = this.src;
    const on = lead?.on === true;
    const dx = on ? lead.x - own.x : 0;
    const dy = on ? lead.y - own.y : 0;
    this.locked = on && reticleLock(dx, dy, own.headingDeg, this.locked);
    if (this.aim) this.aim.lock = this.locked && dx * dx + dy * dy > LOCK_MIN_RANGE_M * LOCK_MIN_RANGE_M;
  }

  private drawSea(p: HudPen): void {
    const v = this.view;
    if (!v) return;
    const px = RENDER_SCALE / p.scale; // 画面の論理 1 px は何 m か
    if (this.src.ring && v.stealth !== STEALTH_CLEAR && v.detectM > 0) this.ring(p, v, px);
    if (this.aim?.on) this.tracks(p, this.aim, px);
    if (this.src.lead?.on) this.reticle(p, this.src.lead.x, this.src.lead.y, v, px);
  }

  /** 見越し点の照準の輪: 艇首の線がこの点を通る所まで来たら、開いた目盛りが閉じて明るくなる＝今撃てば当たる向き */
  private reticle(p: HudPen, x: number, y: number, v: HudView, px: number): void {
    const live = v.aboard > 0 && v.torpOk;
    const want = live && this.locked ? 1 : 0;
    this.lock01 += (want - this.lock01) * 0.25;
    const k = this.lock01;
    const a = live ? 0.8 + 0.2 * k : 0.35;
    const ink = live ? INK_GOLD : INK_DIM;
    if (k > 0.02) p.arc(x, y, 14 * px, 18 * px, 0, 360, ink, 0.45 * k, undefined, true);
    p.arc(x, y, 14 * px, (1.8 + 1.2 * k) * px, 0, 360, ink, a);
    p.arc(x, y, 1.6 * px, 3.2 * px, 0, 360, ink, a);
    const r0 = (23 - 5 * k) * px;
    const r1 = (33 - 9 * k) * px;
    for (let i = 0; i < 4; i++) {
      const s = i === 1 ? 1 : i === 3 ? -1 : 0;
      const c = i === 0 ? -1 : i === 2 ? 1 : 0;
      p.line(x + s * r0, y + c * r0, x + s * r1, y + c * r1, (2.4 + k) * px, ink, a);
    }
  }

  private ring(p: HudPen, v: HudView, px: number): void {
    const { x, y } = this.src.own;
    const R = v.detectM;
    const Rpx = R / px;
    const fade = 1 - Math.min(1, Math.max(0, (Rpx - RING_FADE[0]) / (RING_FADE[1] - RING_FADE[0])));
    if (fade <= 0) return;
    const s = v.stealth;
    if (stealthHot(s)) {
      // 見つかった瞬間に強く光り、あとは細い線に沈む（脈は舵輪と札だけ＝海の上は静かに）
      const f = this.seenS / SEEN_FLASH_S;
      if (f > 0) p.arc(x, y, R, (20 + 26 * f) * px, 0, 360, INK_RED, 0.5 * f * fade, undefined, true);
      p.arc(x, y, R, (2.2 + 2 * f) * px, 0, 360, INK_RED, (0.5 + 0.45 * f) * fade);
      return;
    }
    const near = s === STEALTH_NEAR;
    const n = Math.max(12, Math.min(96, Math.round((2 * Math.PI * Rpx) / (near ? 40 : 34))));
    const step = 360 / n;
    const ink = near ? INK_AMBER : s === STEALTH_SMOKE ? INK_SMOKE : INK_LUME;
    const a = (near ? 0.9 : 0.42) * fade;
    for (let i = 0; i < n; i++) p.arc(x, y, R, (near ? 3 : 2) * px, i * step, i * step + step * (near ? 0.7 : 0.46), ink, a);
    if (near && !Number.isNaN(v.enemyDeg)) {
      // 見えている敵の側だけ濃く（どちらから見つかりそうか）
      p.arc(x, y, R, 16 * px, v.enemyDeg - 26, v.enemyDeg, INK_AMBER, 0, 0.6 * fade, true);
      p.arc(x, y, R, 16 * px, v.enemyDeg, v.enemyDeg + 26, INK_AMBER, 0.6 * fade, 0, true);
    }
  }

  /** 離せば出る線: 艇首から本数ぶん。武装の前の 100 m は点線、その先は薄れていく線と 200 m おきの目盛り */
  private tracks(p: HudPen, aim: AimView, px: number): void {
    const boats = this.src.shooters();
    const ink = aim.cancelled ? INK_DIM : INK_GOLD;
    const k = aim.cancelled ? 0.4 : 1;
    const spread = (aim.count - 1) * aim.spacingDeg;
    for (let b = 0; b < boats.length; b++) {
      const o = boats[b]!;
      for (let i = 0; i < aim.count; i++) {
        const d = (o.headingDeg - spread / 2 + i * aim.spacingDeg) * D2R;
        const s = Math.sin(d);
        const c = -Math.cos(d);
        for (let m = AIM.bowM; m < AIM.armM; m += 20) p.line(o.x + s * m, o.y + c * m, o.x + s * (m + 9), o.y + c * (m + 9), 2.4 * px, ink, 0.45 * k);
        p.line(o.x + s * AIM.armM, o.y + c * AIM.armM, o.x + s * AIM.len, o.y + c * AIM.len, 9 * px, ink, 0.3 * k, 0, true);
        p.line(o.x + s * AIM.armM, o.y + c * AIM.armM, o.x + s * AIM.len, o.y + c * AIM.len, 2.6 * px, ink, 0.95 * k, 0);
        for (let m = AIM.armM; m <= 900; m += AIM.tick) {
          const w = (m === AIM.armM ? 9 : 5) * px;
          const x = o.x + s * m;
          const y = o.y + c * m;
          p.line(x - c * w, y + s * w, x + c * w, y - s * w, 2 * px, ink, (m === AIM.armM ? 0.95 : 0.7 * (1 - m / 1100)) * k);
        }
      }
    }
  }

  private drawTop(p: HudPen): void {
    const v = this.view;
    if (!v) return;
    const { x, y } = this.src.own;
    const px = RENDER_SCALE / p.scale;
    if (this.hurtS > 0) this.wedge(p, x, y, px, this.hurtDeg, INK_RED, Math.min(1, this.hurtS / 0.6), 62);
    if (this.litS > 0) this.wedge(p, x, y, px, v.litDeg, 0xffe3a8, Math.min(1, this.litS / 0.6) * 0.85, 82);
    if (v.turn !== TURN_NONE) this.turnMarks(p, v, x, y, px);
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

  /** 曲がれ: 艇の両脇の太い矢印（どちらへでも・片側）か、その方位の矢印 */
  private turnMarks(p: HudPen, v: HudView, x: number, y: number, px: number): void {
    const beat = 0.5 + 0.5 * Math.sin(this.t * 9);
    const r = (66 + 5 * beat) * px;
    if (v.turn === TURN_TO) {
      const d = v.turnDeg * D2R;
      for (let i = 0; i < 2; i++) p.img(this.arrow, x + Math.sin(d) * (r + i * 20 * px), y - Math.cos(d) * (r + i * 20 * px), INK_AMBER, i === 0 ? 1 : 0.45 + 0.55 * beat, 1.7 * px, v.turnDeg);
      return;
    }
    for (let s = -1; s <= 1; s += 2) {
      if (v.turn !== TURN_ANY && v.turn !== (s < 0 ? TURN_LEFT : TURN_RIGHT)) continue;
      const deg = v.headingDeg + s * (48 + 8 * beat);
      const d = deg * D2R;
      p.imgXY(this.turn, x + Math.sin(d) * r, y - Math.cos(d) * r, s * 1.15 * px, 1.15 * px, INK_AMBER, 1, deg);
    }
  }

  destroy(): void {
    this.sea.destroy();
    this.top.destroy();
  }
}
