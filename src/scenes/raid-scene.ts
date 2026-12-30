// 殴り込みモード（v0.10.1 S1a。CLAUDE.md §2「殴り込みモード」）の戦闘のシーン（世界と絵）: 模擬と同じ世界（systems/raid-battle が core/raid-world の stepRaidWorld を固定ステップで）を進め、
// 艦（systems/raid-ships-view）・艇（raid-boats-view）・艇の機銃の曳光弾（raid-mg-view）・魚雷（raid-torpedo-view）・海と演出（raid-art）を描き、カメラは乗っている隊の隊長艇を任務と同じ
// ズームと見越しで追う（見張りとピンチで引ける）。
// HUD は scenes/raid-hud-scene（Registry の REGISTRY_KEY_RAID の戦闘を読む）。夜の終わりの板の「もう一度」「タイトルへ」は HUD が戦闘の request に書き、ここが動く（同じ出撃の値でやり直す・Title へ）。
// S1a は ?debug&raid=<面>（config/debug-raid）の直行だけ。§7: 物は create で作るだけ・update は進めて写すだけ。
// v0.10.1 S1b: 編成の画面（scenes/raid-menu-scene）からも出撃の値を受ける。決着を見た最初のフレームで面の進みを 1 回だけ記録し（systems/raid-storage。勝てば次の面が開く）、結果の板の
//   「次の面へ」（面 + 1）・「編成へ」（編成の画面）・「もう一度」を受けて動く（reseed の出撃は新しい夜＝seed を替える。?debug&raid の直行は今のまま同じ夜）。
//   「もう一度」「次の面へ」は今の全体方針で出る（一時停止で替えていれば替えた方針。自動の中の切り替えは方針「自動」のまま）。
// v0.10.2: 同じフレームで殴り込みの夜の点をストアへ 1 回だけ足す（ユーザーの決め U-A7。systems/store-storage の recordStoreRaid。?debug の殴り込みは財布の写し）。
// v0.10.3: 出撃の値の gear（殴り込みで効く艇の装備。ユーザーの決め U1）を data の写しに当ててから夜を組む（config/raid-loadout。無ければ base そのもの＝世界は 1 ビットも同じ）。
//   ?debug&raid の直行は &custom=<品の id>|all（任務の ?debug&custom と同じ語）で当てる。
import Phaser from 'phaser';
import { ensureScreenArt } from '../assets/fx-art-queue';
import { dropMissionArt } from '../assets/mission-art';
import { CAMERA_FOLLOW_LERP, DEBUG_CUSTOM_ALL, DEBUG_CUSTOM_ITEMS, REGISTRY_KEY_DATA, REGISTRY_KEY_INPUT, SCENE_KEYS, sortieSeed } from '../config/game-config';
import { DEBUG_RAID_AIRNOW, DEBUG_RAID_DOCTRINE, DEBUG_RAID_FORCE, DEBUG_RAID_NOAIR, DEBUG_RAID_SEED, DEBUG_RAID_STAGE, DEBUG_RAID_TIERS } from '../config/debug-raid';
import { getGameData, type GameData } from '../config/game-data';
import { raidDataNoAir, validateRaid } from '../config/raid-data';
import { raidEffectiveGear, raidSortieData, raidUpgradeIds } from '../config/raid-loadout';
import { getRaidAllyCatalogue } from '../config/raid-store-data';
import { getStoreCatalogue } from '../config/store-data';
import { RAID_ENEMY_TORPEDO_TINT, RAID_ENEMY_WAKE_ALPHA_FACTOR, RAID_ZOOM_MIN } from '../config/raid-art-config';
import { REGISTRY_KEY_RAID, REGISTRY_KEY_RAID_CAM } from '../config/raid-hud-config';
import { VIEW_NORMAL, type CameraView } from '../config/view-config';
import { startMissionInput, type InputState } from '../core/input-state';
import { raidNightCountsOf } from '../core/raid-allies';
import { RAID_DOCTRINE_IDS } from '../core/raid-data';
import { raidLeaderOf } from '../core/raid-manual';
import { RAID_END_NONE, RAID_END_WIN } from '../core/raid-types';
import { drawSea } from '../entities/sea';
import { ensureRaidTextures } from '../assets/raid-ship-art';
import { RAID_REQ_MENU, RAID_REQ_NEXT, RAID_REQ_NONE, RAID_REQ_RETRY, RAID_REQ_TITLE, RaidBattle } from '../systems/raid-battle';
import { AircraftFx } from '../systems/aircraft-fx';
import { BattleView } from '../systems/battle-view';
import { RaidAirView } from '../systems/raid-air-view';
import { RaidArt } from '../systems/raid-art';
import { RaidBoatsView } from '../systems/raid-boats-view';
import { RaidCatView } from '../systems/raid-cat-view';
import { RaidFlagLabel } from '../systems/raid-flag-label';
import { RaidMgView } from '../systems/raid-mg-view';
import { buildRaidSetup, raidForceOf } from '../systems/raid-setup';
import { RaidShipsView } from '../systems/raid-ships-view';
import { isRaidStart, raidStartChecked, type RaidStart } from '../systems/raid-start';
import { recordRaidNight } from '../systems/raid-storage';
import { recordStoreRaid } from '../systems/store-storage';
import { BoatMarks } from '../systems/boat-marks';
import { SeaWatch } from '../systems/sea-watch';
import { raidSquadShooters } from '../systems/raid-shooters';
import { ViewMarks } from '../systems/view-marks';
import { RaidTorpedoView } from '../systems/raid-torpedo-view';

/** HUD（端の印・ピンチ）が読むカメラの見え方（Registry の REGISTRY_KEY_RAID_CAM。毎フレーム書く・確保しない）: 見越しの向き・論理ズーム・カメラの本当の中心（世界の m。前のフレームの描画の値＝乗り換えの途中の追いかけも含む） */
export interface RaidCamView {
  headingDeg: number;
  cameraZoom: number;
  centerX: number;
  centerY: number;
  /** 見方（v0.13.18。拡大と全景の間だけ端の印の置き方が替わる） */
  view: CameraView;
}

export class RaidScene extends Phaser.Scene {
  private raidStart!: RaidStart;
  private data0!: GameData;
  private battle!: RaidBattle;
  private inputState!: InputState;
  private ships?: RaidShipsView;
  private boats?: RaidBoatsView;
  /** v0.10.4 S3: 旗艦と同じ艦が護衛にいる面の「旗艦」の札（ユーザーの決め U-A16） */
  private flag?: RaidFlagLabel;
  private torps?: RaidTorpedoView;
  /** v0.10.1 IP2: 護衛の駆逐艦の九三式（味方の駆逐艦がいる夜だけ本数がある） */
  private enemyTorps?: RaidTorpedoView;
  private mg?: RaidMgView;
  private art?: RaidArt;
  /** v0.10.4 S2: 夜の水上機の絵（水上機のいない面は何も作らない） */
  private air?: RaidAirView;
  /** v0.13.1 S2（U-A20）: 水上機母艦のブラックキャットの絵（水上機母艦のいない夜は作らない） */
  private cats?: RaidCatView;
  /** 飛ぶ機の光と海の影（絵だけ） */
  private planes?: AircraftFx;
  private sea?: Phaser.GameObjects.Graphics;
  private readonly cam: RaidCamView = { headingDeg: 0, cameraZoom: 1, centerX: 0, centerY: 0, view: { mode: VIEW_NORMAL, dx: 0, dy: 0 } };
  /** カメラが追う点（戦闘の anchor を毎フレーム写す。startFollow の的） */
  private readonly follow = new Phaser.Math.Vector2();
  /** カメラ（見張り・ピンチ・拡大・全景。任務と同じ systems/battle-view）と、全景の間の船と機の印 */
  private view!: BattleView;
  private viewMarks?: ViewMarks;
  private leaving = false;
  private watch?: SeaWatch; // 海の上の物の画面の場所（v0.13.20）
  private marks?: BoatMarks; // 自艇のまわりの海の上の印（v0.13.20）

  constructor() {
    super(SCENE_KEYS.raid);
  }

  /** 出撃の値（「もう一度」は同じ値。無ければ ?debug&raid の値＝同じ夜） */
  init(data: unknown): void {
    if (isRaidStart(data)) this.raidStart = data;
    else {
      const custom = DEBUG_CUSTOM_ITEMS ?? [];
      this.raidStart = {
        stage: DEBUG_RAID_STAGE, squads: DEBUG_RAID_FORCE[0], destroyers: DEBUG_RAID_FORCE[1], doctrine: DEBUG_RAID_DOCTRINE ?? 'auto', seed: DEBUG_RAID_SEED, reseed: false, gear: custom, upgrades: custom,
        ...(DEBUG_RAID_TIERS !== null ? { dockTiers: DEBUG_RAID_TIERS } : {}),
      };
    }
  }

  create(): void {
    ensureScreenArt(this.game); // 海と艦艇の絵の残り（ふつうは Title の間に済んでいる）
    dropMissionArt(this); // 前の任務の陸と礁と砲台の絵を下ろす（約 20 MB。v0.13.17）
    const base = (this.data0 = getGameData(this.registry, REGISTRY_KEY_DATA));
    const r0 = this.raidStart;
    // 殴り込みで効く艇の装備と駆逐艦の補強だけを当てた写し（v0.10.3。?debug の all は品の表の全部）
    const gear = raidEffectiveGear(base, r0.gear.includes(DEBUG_CUSTOM_ALL) ? getStoreCatalogue(base).items.map((x) => x.id) : r0.gear);
    const upgrades = raidUpgradeIds(base, r0.upgrades.includes(DEBUG_CUSTOM_ALL) ? getRaidAllyCatalogue(base).allies.map((x) => x.id) : r0.upgrades);
    const sortie = raidSortieData(base, gear, upgrades);
    const data = DEBUG_RAID_NOAIR ? raidDataNoAir(sortie) : sortie; // v0.10.4 S2: ?debug&raid の &noair は夜の水上機を切った写し
    const rules = validateRaid(data);
    const s = (this.raidStart = raidStartChecked(rules, r0.stage, r0.squads, r0.destroyers, r0.doctrine, r0.seed, r0.reseed, gear, upgrades, r0.docks, r0.dockTiers));
    const setup = buildRaidSetup(data, s.stage, rules);
    ensureRaidTextures(this, data, setup, s.tiers); // v0.13.1 S2: その夜の友軍艦の段の絵も
    this.inputState = this.registry.get(REGISTRY_KEY_INPUT) as InputState;
    startMissionInput(this.inputState); // 静音と倍速も切る（どの出撃も切れた状態で始まる）
    this.leaving = false;
    this.battle = new RaidBattle(setup, raidForceOf(s.squads, s.destroyers, s.doctrine, s.docks, s.tiers), s.seed, this.inputState);
    const w = this.battle.w;
    this.sea = drawSea(this, setup.bounds);
    this.ships = new RaidShipsView(this, w);
    this.boats = new RaidBoatsView(this, w);
    this.flag = new RaidFlagLabel(this, w, this.ships.hulls[0]);
    this.torps = new RaidTorpedoView(this, w);
    this.enemyTorps = new RaidTorpedoView(this, w, w.enemyTorpedoes, RAID_ENEMY_TORPEDO_TINT, RAID_ENEMY_WAKE_ALPHA_FACTOR);
    this.mg = new RaidMgView(this, w, data, this.boats.imgs[0] ?? null); // 曳光弾は艇の絵の銃座から（v0.10.1 IP1）
    this.art = new RaidArt(this, w, { hulls: this.ships.hulls, allyHulls: this.ships.allyHulls, boatImgs: this.boats.imgs }, this.battle.anchor);
    this.battle.fx.out = this.art;
    this.battle.fx.aim = this.ships; // 砲口の閃光は艦の絵の砲座から（v0.10.1 IP1）
    this.air = new RaidAirView(this, w, this.art); // v0.10.4 S2: 夜の水上機の絵（機・照明弾・落ちる爆弾）と着弾
    this.battle.fx.airOut = this.air;
    if (w.cats !== null) {
      this.cats = new RaidCatView(this, w, this.art, data.hitRateModel.world.sprite_scale); // v0.13.1 S2: ブラックキャット・落下傘の照明弾・爆弾の水柱
      this.battle.fx.catOut = this.cats;
    }
    this.planes = new AircraftFx(this);
    if (DEBUG_RAID_AIRNOW && w.air !== null) for (const o of w.air.sorties) o.check.forceTrigger = true; // ?debug&raid の &airnow: 哨戒点を待たずに航跡へ寄る

    const world = data.hitRateModel.world;
    this.follow.set(this.battle.anchor.x, this.battle.anchor.y);
    const cam = this.cameras.main;
    this.view = new BattleView(cam, this.inputState, setup.bounds, world.camera_zoom_default, RAID_ZOOM_MIN, world.camera_zoom_max); // 引きの下限だけ任務より広い
    this.viewMarks = new ViewMarks(this);
    this.cam.view = this.view.view;
    cam.startFollow(this.follow, false, CAMERA_FOLLOW_LERP, CAMERA_FOLLOW_LERP);
    this.updateView(0);
    this.cam.centerX = this.battle.anchor.x;
    this.cam.centerY = this.battle.anchor.y;
    this.registry.set(REGISTRY_KEY_RAID, this.battle);
    this.registry.set(REGISTRY_KEY_RAID_CAM, this.cam);
    this.marks = new BoatMarks(this, { own: this.battle.anchor, shooters: raidSquadShooters(this.battle), ring: true, news: this.battle.strikes.t, raid: true });
    this.watch = new SeaWatch(this, { own: this.battle.anchor, view: this.view.view, boats: false, mates: raidSquadShooters(this.battle, false) });
    this.scene.launch(SCENE_KEYS.raidHud, s);

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scene.stop(SCENE_KEYS.raidHud);
      this.marks?.destroy();
      this.watch?.destroy();
      this.marks = this.watch = undefined;
      this.viewMarks?.destroy();
      this.air?.destroy();
      this.planes?.destroy();
      this.cats?.destroy();
      this.art?.destroy();
      this.ships?.destroy();
      this.boats?.destroy();
      this.flag?.destroy();
      this.torps?.destroy();
      this.enemyTorps?.destroy();
      this.mg?.destroy();
      this.sea?.destroy();
      this.viewMarks = undefined;
      this.air = undefined;
      this.cats = undefined;
      this.planes = undefined;
      this.art = undefined;
      this.ships = undefined;
      this.boats = undefined;
      this.flag = undefined;
      this.torps = undefined;
      this.enemyTorps = undefined;
      this.mg = undefined;
      this.sea = undefined;
      this.registry.remove(REGISTRY_KEY_RAID);
      this.registry.remove(REGISTRY_KEY_RAID_CAM);
    });
  }

  override update(_time: number, delta: number): void {
    if (this.leaving) return;
    const b = this.battle;
    if (b.request !== RAID_REQ_NONE) {
      this.leave(b.request);
      return;
    }
    const realDt = delta / 1000;
    b.frame(realDt);
    // 決着を見た最初のフレームで面の進みを 1 回だけ記録する（勝てば次の面が開く。結果の板は決着の RAID_END_PANEL_DELAY_MS 後にこれを読む）
    if (b.endNote === null && b.w.end !== RAID_END_NONE) b.endNote = recordRaidNight(this.raidStart.stage, b.w.end === RAID_END_WIN);
    if (b.storeNote === null && b.w.end !== RAID_END_NONE) b.storeNote = recordStoreRaid(this.data0, raidNightCountsOf(b.w));
    this.marks?.update(realDt);
    this.ships!.update(realDt);
    this.boats!.update(realDt, b.boarded, this.view.zoom);
    this.flag!.update(this.view.zoom);
    this.torps!.update(realDt);
    this.enemyTorps!.update(realDt);
    this.mg!.update(realDt);
    this.art!.update(realDt);
    this.air!.update();
    this.cats?.update();
    this.planes!.update();
    this.follow.set(b.anchor.x, b.anchor.y);
    this.updateView(realDt);
    const mid = this.cameras.main.midPoint;
    this.cam.centerX = mid.x;
    this.cam.centerY = mid.y;
    this.watch?.update(realDt, this.marks?.spotSeq ?? 0);
  }

  /**
   * 結果の板の頼みで動く（もう一度＝同じ面・次の面へ＝面 + 1。今の全体方針で・reseed の出撃は新しい夜。編成へ・タイトルへ）。出撃の値はいつも明示して渡す
   * （Phaser は data を省くと前回の物を使い回す）
   */
  private leave(request: number): void {
    this.leaving = true;
    const s = this.raidStart;
    const seed = s.reseed ? sortieSeed() : s.seed;
    const doctrine = RAID_DOCTRINE_IDS[this.battle.w.doctrine] ?? s.doctrine;
    if (request === RAID_REQ_RETRY) this.scene.restart({ ...s, doctrine, seed });
    else if (request === RAID_REQ_NEXT) this.scene.restart({ ...s, stage: s.stage + 1, doctrine, seed });
    else if (request === RAID_REQ_MENU) this.scene.start(SCENE_KEYS.raidMenu, {});
    else if (request === RAID_REQ_TITLE) this.scene.start(SCENE_KEYS.title);
    else this.leaving = false;
  }

  /** カメラと全景の印（乗っている隊の隊長艇を追い、艇首の先を見る＝任務と同じ） */
  private updateView(dt: number): void {
    const { anchor, boarded, w } = this.battle;
    this.view.update(anchor.x, anchor.y, anchor.headingDeg);
    this.cam.headingDeg = anchor.headingDeg;
    this.cam.cameraZoom = this.view.zoom;
    const lead = boarded >= 0 ? raidLeaderOf(w.squads[boarded]!) : null;
    this.viewMarks!.update(this.inputState.panoOn, lead === null ? null : (this.boats!.imgs[lead.unit] ?? null), this.view.zoom, dt);
  }
}
