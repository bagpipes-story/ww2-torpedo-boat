// 大きい艦（戦艦）と殴り込みの旗艦の最期（v0.13.16。持ち主は systems/sink-fx）: 爆発が船体を走る（0〜0.8 秒）→ 一番大きい爆発と周りの 3 つ・遠くまで照る海・広がる衝撃のうねり（0.9 秒）→ 折れて沈む間の不揃いな誘爆（1.2〜7 秒）
// → 沈み切った所に広く湧く泡。弾薬庫の誘爆の火の柱（explosion-fx の pillar）は使わない＝きのこの柱は「弾薬庫が誘爆」の印のまま（大和型に弾薬庫の規則は無い＝ユーザーの決め）。
// 音は足さない（沈没の段の 2 次の爆発の音は sink-fx が前と同じ秒に鳴らす）。§7: 確保は constructor だけ。乱数は絵だけ。
import { GUN_SHOCK_TINT, LIGHT_BLAST, SMOKE_OIL } from '../config/fire-art-config';
import {
  CAPITAL_BOIL_BEAMS, CAPITAL_BOIL_S, CAPITAL_EXTRA_S, CAPITAL_LIGHT_M, CAPITAL_MAIN_BEAMS, CAPITAL_MAIN_S, CAPITAL_SHOCK_M, CAPITAL_WALK, CAPITAL_WALK_BEAMS, CAPITAL_WALK_GAP_S,
  SINK_REF_BEAM_M,
} from '../config/sink-art-config';
import type { SeededRng } from '../core/rng';
import type { ExplosionFx } from './explosion-fx';
import { WIND_X, WIND_Y } from './fire-kit';
import type { SparkFx } from './spark-fx';

export class CapitalSink {
  /** 枠ごと: 走る爆発・追加の誘爆の次の番号と、一番大きい爆発を出したか */
  private readonly walk: Uint8Array;
  private readonly extra: Uint8Array;
  private readonly main: Uint8Array;

  constructor(slots: number, private readonly explosions: ExplosionFx, private readonly sparks: SparkFx, private readonly rng: SeededRng) {
    this.walk = new Uint8Array(slots);
    this.extra = new Uint8Array(slots);
    this.main = new Uint8Array(slots);
  }

  start(s: number): void {
    this.walk[s] = 0;
    this.extra[s] = 0;
    this.main[s] = 0;
  }

  /** 毎フレーム: 沈み始めてからの秒 a・中心・艇首の向き・長さと船幅 m・沈み始める端（1＝船尾） */
  update(s: number, a: number, x: number, y: number, rot: number, L: number, B: number, end: number): void {
    const r = this.rng;
    const kit = this.sparks.kit;
    const fx = Math.sin(rot);
    const fy = -Math.cos(rot);
    while (this.walk[s]! < CAPITAL_WALK.length && a >= this.walk[s]! * CAPITAL_WALK_GAP_S) {
      const k = this.walk[s]!;
      this.walk[s] = k + 1;
      const d = -end * CAPITAL_WALK[k]! * L; // 沈む端から反対の端へ
      const q = r.nextRange(-0.16, 0.16) * B;
      kit.blast(x + fx * d - fy * q, y + fy * d + fx * q, B * CAPITAL_WALK_BEAMS * r.nextRange(0.85, 1.1), 0, 0.8);
      kit.light.flash(x + fx * d, y + fy * d, 210 + B * (2 + k), LIGHT_BLAST, 0.5 + 0.08 * k, 0.9);
      this.sparks.debris(x + fx * d, y + fy * d, 6, 1.1);
    }
    if (this.main[s] === 0 && a >= CAPITAL_MAIN_S) {
      this.main[s] = 1;
      this.big(x, y, fx, fy, B);
    }
    while (this.extra[s]! < CAPITAL_EXTRA_S.length && a >= CAPITAL_EXTRA_S[this.extra[s]!]!) {
      this.extra[s] = this.extra[s]! + 1;
      const d = r.nextRange(-0.38, 0.38) * L;
      const q = r.nextRange(-0.3, 0.3) * B;
      this.explosions.secondary(x + fx * d - fy * q, y + fy * d + fx * q, Math.pow(B / SINK_REF_BEAM_M, 0.8) * r.nextRange(0.6, 1.1), true);
    }
  }

  /** 一番大きい爆発 */
  private big(x: number, y: number, fx: number, fy: number, B: number): void {
    const r = this.rng;
    const kit = this.sparks.kit;
    const R = B * CAPITAL_MAIN_BEAMS;
    kit.blast(x, y - R * 0.12, R, 0, 1.05);
    for (let k = -1; k <= 1; k++) kit.blast(x + fx * k * B * 1.75 + r.nextRange(-0.3, 0.3) * B, y + fy * k * B * 1.75 - R * (0.15 + 0.3 * r.next()), B * r.nextRange(0.95, 1.25), 0.07 + 0.09 * (k + 1), 1.2);
    // 周りへ弾ける 2 段目（一番大きい玉が赤くなる頃に、縁でもう一度明るく）
    for (let k = 0; k < 5; k++) {
      const a = r.nextRange(0, Math.PI * 2);
      kit.blast(x + fx * r.nextRange(-1.9, 1.9) * B + Math.sin(a) * B * 0.7, y + fy * r.nextRange(-1.9, 1.9) * B - Math.cos(a) * B * 0.7, B * r.nextRange(0.5, 0.85), 0.35 + 0.17 * k, 1.1);
    }
    kit.light.flash(x, y, CAPITAL_LIGHT_M, LIGHT_BLAST, 0.8, 2.6);
    kit.shock.put(false, x, y, CAPITAL_SHOCK_M * 2, CAPITAL_SHOCK_M * 2, r.nextRange(0, 6), 2.4, 0.42, GUN_SHOCK_TINT, 0.12, 0.05);
    this.sparks.debris(x, y, 26, 2.1);
    this.sparks.chunks(x, y, 20, 2.1);
    for (let k = 0; k < 10; k++) kit.smoke.puff(r, SMOKE_OIL, x + WIND_X * 0.5 * k + r.nextRange(-1.6, 1.6) * B * Math.abs(fx) + r.nextRange(-0.4, 0.4) * B, y + WIND_Y * 0.5 * k + r.nextRange(-1.6, 1.6) * B * Math.abs(fy) + r.nextRange(-0.6, 0.2) * B, B * r.nextRange(0.6, 0.9), 0.75 + 0.13 * k);
  }

  /** 沈み切った所に広く湧く泡（前は小さな白い湯気が 3 つ） */
  boil(x: number, y: number, rot: number, B: number): void {
    const kit = this.sparks.kit;
    const w = B * CAPITAL_BOIL_BEAMS * 2;
    kit.shock.put(true, x, y, w * 1.5, w, rot + Math.PI / 2, CAPITAL_BOIL_S, 0.62, 0xb9ccdd, 0.55);
    kit.shock.put(true, x, y, w, w * 0.8, rot + 2.2, CAPITAL_BOIL_S * 0.8, 0.5, 0xc8d8e6, 0.4, 0.5);
    kit.shock.put(false, x, y, w * 2.1, w * 1.9, rot, CAPITAL_BOIL_S * 0.9, 0.24, 0xb9ccdd, 0.3, 0.2);
  }
}
