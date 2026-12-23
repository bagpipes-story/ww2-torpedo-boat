// 暴風の帯（docs/02 §6.8、v0.3.4）の世界側: 帯を進め、中なら旋回率を下げ、速すぎれば波の叩きつけ（HP）を世界に適用し、艇の横揺れを決める。
// 判断は core/storm.ts。絵は systems/storm-fx（v0.13.4 で帯・前線・字・雨筋をそこへ移した。範囲・速さ・乱数・叩きつけは v0.3.4 のまま）。
import type Phaser from 'phaser';
import { STORM_ROLL_DEG, STORM_ROLL_HZ, STORM_ROLL_LERP, STORM_SLAM_BOW_M, STORM_SLAM_SIDE_M } from '../config/ui-config';
import type { BoatState } from '../core/boat-motion';
import type { DamageState } from '../core/gunnery';
import { SeededRng } from '../core/rng';
import { STORM_NONE, createStormState, stepStorm, stormTurnRate, updateStormStatus, type StormParams, type StormState, type StormStatus } from '../core/storm';
import { degToRad } from '../core/units';
import type { MoonPhase } from '../core/visibility';
import { STORM_LABEL_EN } from '../i18n/en/hud';
import { isEn } from '../i18n/lang';
import { emitSpray } from './fx-bus';
import { StormFx } from './storm-fx';

export class StormFront {
  readonly state: StormState;
  /** HUD 用の状態（毎フレーム更新。生成時にも 1 回計算してフレーム 0 から正しい） */
  readonly status: StormStatus = { state: STORM_NONE, gapM: 0, north: true, fast: false };
  /** 艇の横揺れ（度）。中にいる間だけ（叩きつけの蹴りを足す） */
  rollDeg = 0;
  private readonly fx: StormFx;
  private t = 0;
  /** 横揺れの振幅（0〜1）。帯の出入りで角度が跳ねないよう毎フレーム一定割合で寄せる */
  private rollAmp = 0;

  constructor(
    scene: Phaser.Scene,
    private readonly p: StormParams,
    seed: number,
    debugStartY: number,
    boat: BoatState,
    moon: MoonPhase,
    private readonly onSlam: (x: number, y: number) => void,
  ) {
    // 始まりの位置は別系列の乱数（seed+3）を 1 回だけ引く。?debug&storm=Y なら固定
    this.state = createStormState(p, new SeededRng((seed + 3) >>> 0).next());
    if (Number.isFinite(debugStartY)) this.state.southY = debugStartY;
    updateStormStatus(this.status, this.state, p, boat.y, boat.headingDeg, boat.speedMps);
    this.fx = new StormFx(scene, p, moon, isEn() ? STORM_LABEL_EN : '暴風');
  }

  /**
   * 固定ステップ（feelDt は体感の実秒）。帯を進め、叩きつけがあれば HP を減らして水しぶきと揺れ。HP 0 なら true（世界が沈没にする）。旋回率の倍率は turnFactor（世界が乗員と合成して書く）。
   * 判定は艇を動かす前の位置（切り替わりは 1 ステップ遅れる）
   */
  step(feelDt: number, boat: BoatState, ship: BoatState, shipAlive: boolean, damage: DamageState, sinking: boolean): boolean {
    const n = stepStorm(this.state, this.p, boat.y, boat.speedMps, ship.y, shipAlive, feelDt, !sinking);
    if (n <= 0) return false;
    damage.hp = Math.max(0, damage.hp - n * this.p.slamDamage);
    // 艇首の左右に水滴と水柱の音（emitSpray が splash_s を鳴らす）、舳先の水の幕（storm-spray-fx）。叩かれたときだけ sin/cos を計算する
    const h = degToRad(boat.headingDeg);
    const bx = boat.x + Math.sin(h) * STORM_SLAM_BOW_M;
    const by = boat.y - Math.cos(h) * STORM_SLAM_BOW_M;
    const sx = Math.cos(h) * STORM_SLAM_SIDE_M;
    const sy = Math.sin(h) * STORM_SLAM_SIDE_M;
    emitSpray(bx + sx, by + sy, false);
    emitSpray(bx - sx, by - sy, false);
    this.fx.spray.slam(boat);
    this.onSlam(boat.x, boat.y);
    return damage.hp <= 0;
  }

  /** 旋回率に掛ける倍率（中なら turn_rate_factor） */
  get turnFactor(): number {
    return stormTurnRate(this.p, 1, this.state.inside);
  }

  /** 雨の係数（艦と艇を結ぶ線が帯にかかる間だけ） */
  get detectFactor(): number {
    return this.state.los ? this.p.detectFactor : 1;
  }

  get visFactor2(): number {
    return this.state.los ? this.p.visFactor * this.p.visFactor : 1;
  }

  /** 毎フレーム（自艇の絵の同期の前）: HUD の状態・横揺れ */
  updateVisuals(realDt: number, boat: BoatState): void {
    const s = this.state;
    updateStormStatus(this.status, s, this.p, boat.y, boat.headingDeg, boat.speedMps);
    this.t += realDt;
    this.rollAmp += ((s.inside ? 1 : 0) - this.rollAmp) * STORM_ROLL_LERP;
    if (this.rollAmp < 1e-3) this.rollAmp = 0;
    this.rollDeg = this.rollAmp * STORM_ROLL_DEG * Math.sin(2 * Math.PI * STORM_ROLL_HZ * this.t) + this.fx.spray.kickDeg;
  }

  /** 毎フレーム（world-art から。夜明けの段の後＝海と同じフレームの光）: 帯の絵 */
  updateArt(realDt: number, boat: BoatState, lightStep: number): void {
    this.fx.update(realDt, this.state, boat, lightStep);
  }

  destroy(): void {
    this.fx.destroy();
  }
}
