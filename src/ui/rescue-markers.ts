// 救助の任務（v0.8.5 S4。us_07）の縁の印（spec-v0850 §8.2）: 一番近い群（残りのある群）が画面の外なら橙の浮き輪（50 m 刻みの切り上げ・満員と救助の時間の後は出さない）、
// 乗せている間はフィッチの輪が画面の外なら味方の青の艦（輪の縁まで・100 m 刻みの切り上げ）。
// 砲台（v0.8.5 IP5。実機 2 回目「沿岸砲もきちんと描画してください」）: 砲台は浅瀬の縁から 850 m 先の陸で艇の画面にほぼ入らないので、自艇が射界の中にいる間か撃ってから RESCUE_BATTERY_MARKER_HOLD_MS の間、
//   画面の外の一番近い 1 つだけを赤い砲で縁に。撃った時は矢印を膨らませる（砲口の閃光の代わり。実時間）。置き場は ui/marker-field（v0.13.20）。
// §7: 距離の平方根は出ている印のフレームに 1 回。確保しない。
import type Phaser from 'phaser';
import { TEXTURE_KEYS } from '../config/game-config';
import {
  RESCUE_BATTERY_MARKER_HOLD_MS, RESCUE_BATTERY_MARKER_JA, RESCUE_BATTERY_MARKER_STEP_M, RESCUE_BATTERY_PULSE_MS, RESCUE_BATTERY_PULSE_SCALE, RESCUE_FITCH_MARKER_STEP_M, RESCUE_SURVIVOR_MARKER_JA,
  RESCUE_SURVIVOR_MARKER_STEP_M,
} from '../config/rescue-hud-config';
import type { BoatTelemetry } from '../core/boat-motion';
import { EdgeMarker, HULL_OUT, SMALL_OUT } from './edge-marker';
import { isEn, pick } from '../i18n/lang';
import { RESCUE_MARKER_EN, rescueNameEn } from '../i18n/en/rescue';

/** 救命胴衣の橙 */
const INK_VEST = 0xffb45a;

export class RescueEdgeMarkers {
  private readonly survivors: EdgeMarker;
  private readonly fitch: EdgeMarker;
  /** 砲台の印（砲台ごと）・最後に見た撃った数・撃った実時刻 ms（まだ撃っていなければ −∞） */
  private readonly batteries: EdgeMarker[] = [];
  private readonly fired: Uint32Array;
  private readonly firedAt: Float64Array;

  constructor(private readonly scene: Phaser.Scene, fitchJa: string, batteryCount = 0) {
    this.survivors = new EdgeMarker(scene, { sign: 'buoy', ink: INK_VEST, textureKey: TEXTURE_KEYS.homeMarker, labelPrefix: pick(RESCUE_SURVIVOR_MARKER_JA, RESCUE_MARKER_EN.survivors), stepM: RESCUE_SURVIVOR_MARKER_STEP_M, roundUp: true, hideMargin: SMALL_OUT });
    this.fitch = new EdgeMarker(scene, { sign: 'ship', textureKey: TEXTURE_KEYS.homeMarker, labelPrefix: isEn() ? rescueNameEn(fitchJa) : fitchJa, stepM: RESCUE_FITCH_MARKER_STEP_M, roundUp: true, hideMargin: HULL_OUT });
    for (let i = 0; i < batteryCount; i++) this.batteries.push(new EdgeMarker(scene, { sign: 'battery', textureKey: TEXTURE_KEYS.targetMarker, labelPrefix: pick(RESCUE_BATTERY_MARKER_JA, RESCUE_MARKER_EN.battery), stepM: RESCUE_BATTERY_MARKER_STEP_M, hideMargin: 0 }));
    this.fired = new Uint32Array(batteryCount);
    this.firedAt = new Float64Array(batteryCount).fill(-Infinity);
  }

  /** 毎フレーム（敵と家の印の後）: 砲台 → フィッチ → 生存者（危ない物が先に良い所を取る） */
  refresh(t: BoatTelemetry): void {
    const r = t.rescue;
    if (!r) return;
    if (this.batteries.length > 0) this.refreshBatteries(t);
    const carry = r.aboard > 0;
    this.fitch.refresh(r.fitchDx, r.fitchDy, carry, t, carry ? Math.max(0, Math.hypot(r.fitchDx, r.fitchDy) - r.fitchRingM) : undefined);
    this.survivors.refresh(r.nearDx, r.nearDy, r.nearCount > 0 && !r.timeUp && r.aboard < r.capacity, t);
  }

  /** 条件を満たす砲台のうち自艇に一番近い 1 つだけ（ハードで 3 つが下の縁に並んで詰まった）。どの砲台が撃っても矢印を膨らませる */
  private refreshBatteries(t: BoatTelemetry): void {
    const r = t.rescue!;
    const now = this.scene.time.now;
    let pick = -1;
    let best = Infinity;
    let youngest = Infinity;
    for (let i = 0; i < this.batteries.length; i++) {
      const f = i < r.batteryFired.length ? r.batteryFired[i]! : 0;
      if (f !== this.fired[i]) {
        this.fired[i] = f;
        this.firedAt[i] = now;
      }
      const age = now - this.firedAt[i]!;
      if (age < youngest) youngest = age;
      const dx = r.batteryDx[i] ?? NaN;
      const dy = r.batteryDy[i] ?? NaN;
      const d2 = dx * dx + dy * dy;
      if ((r.batteryInArc[i] === 1 || age < RESCUE_BATTERY_MARKER_HOLD_MS) && d2 < best) {
        best = d2;
        pick = i;
      }
    }
    for (let i = 0; i < this.batteries.length; i++) {
      const m = this.batteries[i]!;
      m.refresh(r.batteryDx[i] ?? NaN, r.batteryDy[i] ?? NaN, i === pick, t);
      if (i === pick) m.setArrowScale(youngest < RESCUE_BATTERY_PULSE_MS ? 1 + (RESCUE_BATTERY_PULSE_SCALE - 1) * (1 - youngest / RESCUE_BATTERY_PULSE_MS) : 1);
    }
  }

  destroy(): void {
    this.survivors.destroy();
    this.fitch.destroy();
    for (const m of this.batteries) m.destroy();
  }
}
