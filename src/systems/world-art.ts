// v0.7.0 S3a（アートと音①：コードで描く絵。spec-v0700 §5）: 世界の絵（演出）の持ち主。MissionWorld が世界を作る最後に 1 つ作り、world-visuals の最後の 1 行で更新・破棄する（R13）。
// S3a は海の面（systems/sea-fx: 海の面・夜明けの光・月のきらめき）。S3b は航跡（systems/wake-fx。IP1a で道のりに沿う泡の尾）と爆発のプール（systems/explosion-fx。mission-effects の playExplosion に登録＝R12）。
// S3c は炎と煙（systems/fire-fx）（岸と陸の絵は v0.13.17 から systems/land-fx）。世界の論理の状態は読むだけ（art-rules）。乱数はそれぞれの演出が絵だけの SeededRng を持つ（R30）。
// IP1b（U3）: 火花のプール（systems/spark-fx。fx-bus に登録＝SplashPool の船体への命中と砲口・火災の火の粉。v0.13.16 から火の道具箱＝火の玉・煙・海と船体を照らす光もここが持つ）、沈没の段（systems/sink-fx）。
// IP2（U6）: 昼の割合（夜明けの段 lightStep / SEA_LIGHT_STEPS）を毎フレーム爆発に渡す（明るい海の ADD の光を下げる）。
// v0.7.2 S3（音。brief L28）: 命中スローの残り秒を読むだけの口として世界を音に登録し（registerSfxSlowMo）、破棄で外す（聞き手と同じ形。音は slowMoLeftS を読むだけ）。
// v0.8.0 S2（spec-v0800 §4.10）: 海峡の両岸の陸と字（systems/strait-terrain。us_04 の setup.shores だけ。動かない絵）を岸の帯の後に作る。
// v0.8.1 IP1: 岸の陰の絵（systems/backdrop-fx＝暗い陸と岸の陰の海。背に岸のある任務＝us_06 だけ。無い任務は null＝物も絵の鍵も増えない）を海峡の陸の後に作る。
// v0.13.1 IP6（ユーザーの要望 2026-12-22）: 艦の傷みの 3 段階（systems/ship-damage-fx。小破・中破・大破＝焼け跡・煙・炎・照り返し。艦の隊か味方の輸送船のいる世界だけ）。v0.9.1 IP2 の中破の煙に替えた。
// v0.10.0 S0b Part B: 魚雷への射撃の見た目（systems/torpedo-defense-fx。史実モードで隊に射撃のある世界だけ。無い世界は null＝毎フレームの仕事も物も増えない）。弾薬庫の誘爆の後に進める。
// v0.13.2: 礁と浅瀬の絵（systems/shoal-fx。浅瀬のある任務だけ。海の面の次に進める）。
// v0.8.2 S2b（D-A4・L31）: 弾薬庫の誘爆の見た目（systems/magazine-fx。隊に弾薬庫のある世界＝us_05 だけ。無い任務は null＝毎フレームの仕事も物も増えない）。爆発のプールの後・沈没の段の前に進める。
import type Phaser from 'phaser';
import { SEA_LIGHT_STEPS } from '../config/dawn-config';
import { missionArtHeavy } from '../assets/mission-art';
import { setupDayStart } from '../core/dawn-air';
import { AircraftFx } from './aircraft-fx';
import { BackdropFx, type BackdropFxWorldView } from './backdrop-fx';
import { LandFx } from './land-fx';
import { ExplosionFx } from './explosion-fx';
import { FireFx, type FireWorldView } from './fire-fx';
import { registerSparkFx } from './fx-bus';
import { MagazineFx, type MagazineFxWorldView } from './magazine-fx';
import { registerExplosionFx } from './mission-effects';
import { SeaFx } from './sea-fx';
import { registerSfxListener, registerSfxSlowMo } from './sfx-bus';
import { ShipDamageFx } from './ship-damage-fx';
import type { ShipDamageWorldView } from './ship-damage-view';
import { ShoalFx } from './shoal-fx';
import { SinkFx } from './sink-fx';
import { SparkFx } from './spark-fx';
import { StraitTerrain } from './strait-terrain';
import { TorpedoDefenseFx, type TorpedoDefenseFxWorldView } from './torpedo-defense-fx';
import { TorpedoTracks, type TorpedoTracksWorldView } from './torpedo-tracks';
import { WakeFx, type WakeWorldView } from './wake-fx';
import type { BoatState } from '../core/boat-motion';
import type { WorldSetup } from './world-setup';
import { gfxLevel } from './gfx-level';
import { watchBattle } from './gfx-watch';
import { HudVeil } from './hud-veil';
import { lightHulls } from './hull-lights';
import { dropLitTextures } from './lit-textures';
import { shipLightsReset } from './ship-lights';

/** 世界から読む物（MissionWorld がそのまま満たす） */
export type ArtWorldView = WakeWorldView &
  TorpedoTracksWorldView &
  FireWorldView &
  BackdropFxWorldView &
  ShipDamageWorldView &
  MagazineFxWorldView &
  TorpedoDefenseFxWorldView & {
    readonly setup: WorldSetup;
    readonly dawn: { readonly lightStep: number };
    /** 暴風の帯の絵（v0.13.4。帯のある任務だけ。持ち主は StormFront） */
    readonly storm?: { updateArt(realDt: number, boat: BoatState, lightStep: number): void } | null;
    /** 命中スローの残り秒（v0.7.2 S3。音が読むだけ） */
    readonly slowMoLeftS: number;
  };

export class WorldArt {
  private readonly sea: SeaFx;
  private readonly shoal: ShoalFx | null;
  private readonly wake: WakeFx;
  private readonly veil: HudVeil;
  private readonly tracks: TorpedoTracks;
  private readonly explosions: ExplosionFx;
  private readonly fire: FireFx;
  private readonly sparks: SparkFx;
  private readonly sink: SinkFx;
  private readonly land: LandFx;
  private readonly strait: StraitTerrain | null;
  private readonly backdrop: BackdropFx | null;
  private readonly magazine: MagazineFx | null;
  private readonly shipDamage: ShipDamageFx | null;
  private readonly tdef: TorpedoDefenseFx | null;
  private readonly aircraft: AircraftFx;

  constructor(private readonly scene: Phaser.Scene, w: ArtWorldView) {
    gfxLevel.setBattle(true); // 1 コマの間を測り始める（systems/gfx-level）
    this.sea = new SeaFx(scene, w.setup.mission.moon, setupDayStart(w.setup), w.setup.mission.bounds); // v0.8.5 S0: 救助（rescue。us_07）も昼から
    this.shoal = ShoalFx.of(scene, w.setup.mission); // 礁と浅瀬の絵（v0.13.2。浅瀬のある任務だけ）
    this.wake = new WakeFx(scene, w);
    this.veil = new HudVeil(scene); // 上の縁の暗がり（HUD の字の下）
    this.tracks = new TorpedoTracks(scene, w); // 雷跡の光る泡の筋（凍結の torpedo-pool の状態を読むだけ）
    this.sparks = new SparkFx(scene);
    registerSparkFx(this.sparks); // 世界の作成前・破棄後の水柱・砲口・火の粉の火花は何もしない（R12 と同じ）
    this.explosions = new ExplosionFx(scene, this.sparks);
    registerExplosionFx(this.explosions); // 世界の作成前・破棄後の playExplosion は何もしない（R12）
    this.sink = new SinkFx(scene, this.explosions, this.sparks);
    this.shipDamage = ShipDamageFx.of(scene, w, this.sparks.kit); // 艦の傷みの 3 段階（v0.13.1 IP6。艦のいる世界だけ。艇の火災の炎と煙の下）
    this.fire = new FireFx(scene, w, this.sink, this.sparks.kit.light);
    this.land = new LandFx(scene, w.setup, w.boat.state); // 陸の絵（v0.13.17。岸の無い任務は空）
    this.strait = w.setup.shores ? new StraitTerrain(scene, w.setup) : null;
    this.backdrop = w.setup.backdrop && w.destroyers?.backdrop ? new BackdropFx(scene, w) : null;
    this.magazine = MagazineFx.of(this.explosions, w); // 弾薬庫の誘爆の見た目（v0.8.2 S2b。隊に弾薬庫のある世界だけ）
    this.tdef = TorpedoDefenseFx.of(scene, this.explosions, w); // 魚雷への射撃の曳光弾・水柱・水中爆発（v0.10.0 S0b Part B。史実モードで隊に射撃のある世界だけ）
    this.aircraft = new AircraftFx(scene); // 飛ぶ機の光と海の影（場面の機の絵を集める＝世界の物を全部作った後）
    registerSfxListener(w.boat.state); // 音の聞き手は自艇（v0.7.1 S1。位置を読むだけ。世界の作成前・破棄後の位置つきの音は鳴らさない＝R12 と同じ）
    registerSfxSlowMo(w); // 命中スローの音（v0.7.2 S3。slowMoLeftS を読むだけ。世界の作成前・破棄後はスローなし）
  }

  /** 毎フレーム（world-visuals の最後。夜明けの段は w.dawn.updateVisuals の後なのでこのフレームの値。船体の絵も同期の後） */
  update(realDt: number, w: ArtWorldView): void {
    watchBattle(this.scene, w.slowMoLeftS > 0 || missionArtHeavy()); // 陸を焼いている間の遅さは、絵の重さと思わない（v0.13.17）
    this.sea.update(realDt, w.dawn.lightStep);
    this.shoal?.update(realDt, w.dawn.lightStep);
    this.land.update(realDt, w.dawn.lightStep, w.boat.state);
    w.storm?.updateArt(realDt, w.boat.state, w.dawn.lightStep);
    this.wake.update(realDt, w);
    this.tracks.update(realDt);
    this.explosions.setDaylight(w.dawn.lightStep / SEA_LIGHT_STEPS);
    this.explosions.update(realDt);
    this.magazine?.update(realDt);
    this.tdef?.update(realDt);
    this.shipDamage?.update(realDt);
    this.fire.update(realDt);
    this.sink.update(realDt);
    this.sparks.update(realDt);
    this.backdrop?.update(realDt, w);
    this.aircraft.update();
    lightHulls(this.scene, this.sparks.kit.light, realDt); // このフレームの火の光と灯りを船体の絵へ（全部の演出の後）
  }

  destroy(): void {
    gfxLevel.setBattle(false);
    registerExplosionFx(null);
    registerSparkFx(null);
    registerSfxListener(null);
    registerSfxSlowMo(null);
    this.sea.destroy();
    this.shoal?.destroy();
    this.wake.destroy();
    this.veil.destroy();
    this.tracks.destroy();
    this.tdef?.destroy();
    this.explosions.destroy();
    this.shipDamage?.destroy();
    this.fire.destroy();
    this.sink.destroy();
    this.sparks.destroy(); // 光と火の道具箱はこの中＝水の層の後
    this.land.destroy();
    this.strait?.destroy();
    this.backdrop?.destroy();
    this.aircraft.destroy();
    shipLightsReset();
    dropLitTextures(); // 艦と艇の光の表を GPU から下ろす（次の出撃で要る物だけまた上がる）
  }
}
