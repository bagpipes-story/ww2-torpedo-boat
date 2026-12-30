// 任務の画面の縁の印（v0.6.4 で scenes/hud-scene から切り出し。v0.13.20 で「夜の計器」の姿に）: 敵（駆逐艦・大発・脅威の PT）・帰投・敵機・岸・味方の大発・隼艇・雷撃の PT と輸送船（jp_04）・中継（us_05）・
// レーダー（us_04。ui/radar-marker）・救助（us_07。ui/rescue-markers）・空襲下の退避（jp_03。ui/evac-markers。帰投の印は作らない）。
// 名は出さない＝形と色と、縁の所の向き（ui/edge-marker）。場所は ui/marker-field が決め、先に置いた印が良い所を取る＝refresh の順が大事さの順: 帰る段は家が先、ほかは敵 → 家 → 敵機 → 雷撃 → 輸送 → …。
// 空いた所が無ければ後の印は出ない（向きは舵輪の縁に出ている）。2 本ずつの古いずらし（marker-separation・右下の角・一時停止の塊）はやめた。
import Phaser from 'phaser';
import { CONVOY_MARKER_LABEL, CONVOY_MARKER_STEP_M } from '../config/convoy-config';
import { TEXTURE_KEYS } from '../config/game-config';
import { BARGE_MARKER_LABEL, COAST_MARKER_LABEL } from '../config/hunt-config';
import { INK_ORANGE } from '../config/hud-ink-config';
import type { PrototypeMission } from '../config/mission-data';
import { LANDING_RUNNER_MARKER_LABEL, LANDING_SHIP_MARKER_LABEL } from '../config/landing-config';
import { PT_MARKER_LABEL } from '../config/pt-config';
import { RELAY_MARKER_LABEL_JA, RELAY_MARKER_STEP_M } from '../config/recon-hud-config';
import { HOME_MARKER_DISTANCE_STEP_M, PLANE_DISTANCE_STEP_M, TARGET_MARKER_DISTANCE_STEP_M } from '../config/ui-config';
import type { BoatTelemetry } from '../core/boat-motion';
import { LANDING_DIST_STEP_M } from '../core/landing';
import { RECON_PENDING } from '../core/recon-report';
import { MARKER_EN, ptMarkerNameEn } from '../i18n/en/hud';
import { LANDING_MARKER_EN } from '../i18n/en/landing';
import { CONVOY_LABEL_EN, gunboatNameEn } from '../i18n/en/pt';
import { RELAY_MARKER_EN } from '../i18n/en/recon';
import { isEn, pick } from '../i18n/lang';
import { EdgeMarker } from './edge-marker';
import { snappedDistM } from './edge-marker-screen';
import { EvacEdgeMarkers } from './evac-markers';
import { landingRunnerMarkerShown, landingShipMarkerShown } from './landing-markers';
import { RadarEdgeMarker } from './radar-marker';
import { RescueEdgeMarkers } from './rescue-markers';

const HOME_JA = '帰投';
const ENEMY_JA = '敵';
const PLANE_JA = '敵機';
/** 雷撃に来る PT の色（敵の赤より橙に寄せる＝戦う PT の印と見分ける） */
const INK_RUNNER = INK_ORANGE;
/** 護衛の隼艇の印の倍 */
const ESCORT_K = 0.82;
/** 中継の輪と同じ黄 */
const INK_RELAY = 0xffe066;

/** 敵の印の名（道具が読む）: 米PT の隊は「PT」・名のある隊（us_07 の S ボート）はその名・大発・ほかは敵 */
function targetName(m: PrototypeMission, t: BoatTelemetry, guns: boolean): string {
  if (m.ptBoats) return t.ptNames ? (isEn() ? ptMarkerNameEn(m.enemyId) : t.ptNames.nameJa) : PT_MARKER_LABEL;
  return guns ? pick(BARGE_MARKER_LABEL, MARKER_EN.barge) : pick(ENEMY_JA, MARKER_EN.enemy);
}

/** 艦の印は、船体の真ん中が画面の外へこれだけ出てから（まだ半分見えている艦の上に印を重ねない）・小さい艇と機は端に来たら */
export const HULL_OUT = -40;
const SMALL_OUT = -6;

export class HudMarkers {
  private readonly target: EdgeMarker;
  private readonly home?: EdgeMarker;
  /** 敵機（夜の水上機・夜明けの空襲・夜の哨戒機。どれかがある任務だけ） */
  private readonly plane?: EdgeMarker;
  /** 浅瀬の縁（大発を狩る任務だけ） */
  private readonly coast?: EdgeMarker;
  /** 最寄りの味方の大発（輸送隊の任務だけ）・隼艇（jp_01 のハードだけ） */
  private readonly convoy?: EdgeMarker;
  private readonly gunboat?: EdgeMarker;
  /** 揚陸の任務（jp_04 だけ）: 輸送船へ向かう PT と、輸送船 */
  private readonly runner?: EdgeMarker;
  private readonly ship?: EdgeMarker;
  /** 中継（us_05 だけ。中継待ちの間） */
  private readonly relay?: EdgeMarker;
  private readonly evac?: EvacEdgeMarkers;
  private readonly radar?: RadarEdgeMarker;
  private readonly rescue?: RescueEdgeMarkers;
  /** 前のフレームの敵の位置（自艇から m。印が別の艦に替わったかを見る） */
  private lastDx = NaN;
  private lastDy = NaN;

  constructor(scene: Phaser.Scene, mission: PrototypeMission, t: BoatTelemetry) {
    const guns = mission.mainWeapon === 'guns';
    // 距離の刻みは今までの値（大発と PT は切り上げ＝2 行目と同じ距離。帰投は輪の縁まで・切り上げ）
    this.target = new EdgeMarker(scene, { sign: mission.ptBoats ? 'boat' : guns ? 'barge' : 'ship', textureKey: TEXTURE_KEYS.targetMarker, labelPrefix: targetName(mission, t, guns), stepM: TARGET_MARKER_DISTANCE_STEP_M, roundUp: guns || mission.ptBoats !== null, hideMargin: mission.ptBoats || guns ? SMALL_OUT : HULL_OUT });
    if (t.evac.enabled) this.evac = new EvacEdgeMarkers(scene);
    else this.home = new EdgeMarker(scene, { textureKey: TEXTURE_KEYS.homeMarker, labelPrefix: pick(HOME_JA, MARKER_EN.home), stepM: HOME_MARKER_DISTANCE_STEP_M, roundUp: true });
    if (t.seaplaneEnabled || t.dawn.strikeEnabled || t.patrol.enabled) this.plane = new EdgeMarker(scene, { sign: 'plane', textureKey: TEXTURE_KEYS.targetMarker, labelPrefix: pick(PLANE_JA, MARKER_EN.plane), stepM: PLANE_DISTANCE_STEP_M, roundUp: true, hideMargin: SMALL_OUT });
    if (mission.coast && mission.barges) this.coast = new EdgeMarker(scene, { textureKey: TEXTURE_KEYS.coastMarker, labelPrefix: pick(COAST_MARKER_LABEL, MARKER_EN.coast), stepM: HOME_MARKER_DISTANCE_STEP_M, roundUp: true, hideInPano: true });
    if (mission.convoy) this.convoy = new EdgeMarker(scene, { sign: 'barge', textureKey: TEXTURE_KEYS.homeMarker, labelPrefix: pick(CONVOY_MARKER_LABEL, CONVOY_LABEL_EN.barge), stepM: CONVOY_MARKER_STEP_M, roundUp: true });
    if (t.gunboat.enabled) this.gunboat = new EdgeMarker(scene, { sign: 'boat', textureKey: TEXTURE_KEYS.homeMarker, labelPrefix: isEn() ? gunboatNameEn(t.gunboat.labelJa) : t.gunboat.labelJa, stepM: CONVOY_MARKER_STEP_M, roundUp: true, hideMargin: 0 });
    if (this.gunboat) this.gunboat.size = ESCORT_K; // 守る相手（大発）より静かに
    if (t.landing.enabled) {
      this.runner = new EdgeMarker(scene, { sign: 'boat', ink: INK_RUNNER, textureKey: TEXTURE_KEYS.targetMarker, labelPrefix: pick(LANDING_RUNNER_MARKER_LABEL, LANDING_MARKER_EN.runner), stepM: LANDING_DIST_STEP_M, roundUp: true });
      this.ship = new EdgeMarker(scene, { sign: 'ship', textureKey: TEXTURE_KEYS.homeMarker, labelPrefix: pick(LANDING_SHIP_MARKER_LABEL, LANDING_MARKER_EN.ship), stepM: LANDING_DIST_STEP_M, roundUp: true, hideMargin: 0 });
    }
    if (t.recon) this.relay = new EdgeMarker(scene, { sign: 'relay', ink: INK_RELAY, textureKey: TEXTURE_KEYS.coastMarker, labelPrefix: pick(RELAY_MARKER_LABEL_JA, RELAY_MARKER_EN), stepM: RELAY_MARKER_STEP_M, roundUp: true });
    if (t.rescue) this.rescue = new RescueEdgeMarkers(scene, t.rescue.fitchJa, t.rescue.batteryDx.length);
    if (t.radar.enabled) this.radar = new RadarEdgeMarker(scene);
  }

  /** 魚雷が当たった（自艇からの位置 m）: その艦の印が縁に出ていれば金に光る */
  strike(t: BoatTelemetry, dx: number, dy: number): void {
    if ((t.enemyDx - dx) ** 2 + (t.enemyDy - dy) ** 2 < 200 * 200) this.target.flash();
  }

  /** 毎フレーム（避ける箱を並べた後＝ui/sea-side の begin）。大事な印から順に置く。runS は狙った艦に魚雷が着くまでの秒（NaN は無し・その艦の自艇からの位置 aimDx・aimDy） */
  refresh(t: BoatTelemetry, goHome: boolean, runS = NaN, aimDx = NaN, aimDy = NaN): void {
    if (goHome) this.refreshHome(t);
    // 狙った艦がこの印の艦（いちばん近い見えている艦）の時だけ、距離の代わりに秒を出す
    this.target.runS = !Number.isNaN(runS) && (t.enemyDx - aimDx) ** 2 + (t.enemyDy - aimDy) ** 2 < 100 * 100 ? runS : NaN;
    if ((t.enemyDx - this.lastDx) ** 2 + (t.enemyDy - this.lastDy) ** 2 > 200 * 200) this.target.flash(false); // 沈んで次の艦の印になった
    this.lastDx = t.enemyDx;
    this.lastDy = t.enemyDy;
    this.target.refresh(t.enemyDx, t.enemyDy, t.enemySighted, t);
    if (!goHome) this.refreshHome(t);
    // 夜の哨戒機の距離は µm に丸めた hypot（半径ちょうどの機で 900 m と 1000 m を行き来した。v0.6.7 ux:ux-2）
    const near = !Number.isNaN(t.planeDx);
    this.plane?.refresh(t.planeDx, t.planeDy, near, t, t.patrol.enabled && near ? snappedDistM(t.planeDx, t.planeDy) : undefined);
    this.evac?.refresh(t);
    if (this.ship) this.refreshLanding(t);
    if (this.relay) this.refreshRelay(t);
    this.rescue?.refresh(t);
    this.radar?.refresh(t);
    this.convoy?.refresh(t.convoy.nearestDx, t.convoy.nearestDy, !Number.isNaN(t.convoy.nearestDx), t, t.convoy.nearestM);
    const g = t.gunboat;
    this.gunboat?.refresh(g.dx, g.dy, !g.sunk && !g.resolved, t, g.distM, g.inSight);
    this.coast?.refresh(t.coastDx, t.coastDy, !Number.isNaN(t.coastDy), t);
  }

  /** 帰投の印が今 出ている（全景で輪に立っている間も。出ていない間は、呼びかけの文が距離を言う＝ui/mission-desk） */
  get homeShown(): boolean {
    return this.home?.isDrawn ?? true;
  }

  private refreshHome(t: BoatTelemetry): void {
    this.home?.refresh(t.homeDx, t.homeDy, !t.atHome, t, t.homeEdgeM);
  }

  /** 揚陸の任務: 視程の外の PT（絵が無い）は画面の内でも縁から指す（海の上の ▼ が立っていれば出さない＝ui/landing-markers） */
  private refreshLanding(t: BoatTelemetry): void {
    const l = t.landing;
    this.runner!.refresh(l.reportDx, l.reportDy, landingRunnerMarkerShown(l), t, undefined, l.reportSighted);
    this.ship!.refresh(l.shipDx, l.shipDy, landingShipMarkerShown(l), t, l.shipDistM);
  }

  /** 中継の印: 中継待ちの間だけ。距離は輪の縁まで（平方根は出ている間のフレームに 1 回） */
  private refreshRelay(t: BoatTelemetry): void {
    const r = t.recon!;
    const show = r.stage === RECON_PENDING;
    this.relay!.refresh(r.relayDx, r.relayDy, show, t, show ? Math.max(0, Math.hypot(r.relayDx, r.relayDy) - r.relayRadiusM) : undefined);
  }

  destroy(): void {
    for (const m of [this.target, this.home, this.plane, this.coast, this.convoy, this.gunboat, this.runner, this.ship, this.relay, this.evac, this.radar, this.rescue]) m?.destroy();
  }
}
