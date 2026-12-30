// 魚雷の海の上の印（v0.13.20。systems/boat-marks が持つ）: 見越し点の照準の輪・押している間の「離せば出る線」・撃った後、狙った艦を囲む 4 つの金の弧とあと何秒。世界は読むだけ＝見た目だけ。
// 秒と相手は「撃った時に目で見えていた艦」だけで決まる（systems/strike-feed）＝不発・外れを早く言わない・見えなくなった艦には出さない。太さは画面の px でそろえる。§7: 1 枚の絵の四角を積むだけ・確保しない。
import { NUM_L } from '../config/hud-atlas-config';
import { INK_DIM, INK_GOLD } from '../config/hud-ink-config';
import { ARM_M, LOCK_MIN_RANGE_M, reticleLock, reticleNear, type AimView } from '../core/aim-view';
import type { HudTelemetry } from '../core/hud-telemetry';
import type { HudView } from '../core/hud-view';
import type { HudFrame } from '../assets/hud-atlas-build';
import type { MarksSource } from './boat-marks';
import type { HudPen } from './hud-pen';

/** 線の長さ m・武装の前の距離・目盛りの間 m */
const AIM = { armM: ARM_M, len: 1300, tick: 200, bowM: 14 } as const;
/** 狙った艦の弧: 半径（px。着く頃に縮む）・弧の長さ（度）・秒の字の倍 */
const RUN = { r: 62, more: 26, arcDeg: 44, numK: 0.92 } as const;
const D2R = Math.PI / 180;

export class TorpedoMarks {
  /** 艇首の線が見越し点に合っている（輪が閉じる・魚雷の盤が金になる。決めは core/aim-view の 1 つ） */
  private lined = false;
  private lock01 = 0;
  private run01 = 0;
  private rx = 0;
  private ry = 0;
  private readonly glow: HudFrame;

  constructor(private readonly src: MarksSource, pen: HudPen) {
    this.glow = pen.frameOf('glow');
  }

  draw(p: HudPen, v: HudView, aim: AimView | null, px: number, t: number): void {
    if (aim?.on) this.tracks(p, aim, px);
    const { lead, own } = this.src;
    const on = lead?.on === true;
    const dx = on ? lead.x - own.x : 0;
    const dy = on ? lead.y - own.y : 0;
    this.lined = on && reticleLock(dx, dy, own.headingDeg, this.lined);
    const dist = on ? Math.sqrt(dx * dx + dy * dy) : 0; // 見越し点は狙う艦と同じ距離に出る（systems/mission-effects の LeadMarker）
    const lock = this.lined && dist > LOCK_MIN_RANGE_M;
    if (aim) {
      aim.lock = lock;
      aim.near = lock && reticleNear(dist, aim.goodM, aim.near);
    }
    if (on && v.aboard > 0) this.reticle(p, lead.x, lead.y, v, px, lock);
    this.countdown(p, this.src.news, px, t);
  }

  /** 見越し点の照準の輪: 艇首の線がこの点を通る所まで来たら、開いた目盛りが閉じて明るくなる＝今撃てば当たる向き */
  private reticle(p: HudPen, x: number, y: number, v: HudView, px: number, lock: boolean): void {
    const live = v.aboard > 0 && v.torpOk;
    const want = live && lock ? 1 : 0;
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

  /** 狙った艦を囲む 4 つの弧と、着くまでの秒（艦の右肩）。秒が減るほど輪が締まる */
  private countdown(p: HudPen, n: HudTelemetry, px: number, t: number): void {
    const on = n.aimOn;
    if (on) {
      this.rx = n.aimX;
      this.ry = n.aimY;
    }
    this.run01 += ((on ? 1 : 0) - this.run01) * 0.16;
    const a = this.run01;
    if (a < 0.03) return;
    const left = on ? n.runLeftS : 0;
    const r = (RUN.r + RUN.more * Math.min(1, left / 6)) * px;
    const spin = t * 26;
    for (let i = 0; i < 4; i++) p.arc(this.rx, this.ry, r, 3 * px, spin + i * 90 - RUN.arcDeg / 2, spin + i * 90 + RUN.arcDeg / 2, INK_GOLD, 0.92 * a);
    if (!on) return;
    const s = Math.max(1, Math.ceil(left));
    const k = RUN.numK * px;
    const w = p.numWidth(NUM_L, s) * k;
    const x = this.rx + r * 0.78 + 8 * px;
    const y = this.ry - r * 0.78 - 6 * px;
    p.img(this.glow, x + w / 2, y, 0x02060d, 0.62 * a, 0.86 * px);
    p.num(NUM_L, s, x, y, INK_GOLD, a, k);
  }
}
